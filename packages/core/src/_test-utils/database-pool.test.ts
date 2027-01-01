import { inspect } from "node:util";
import { db, sql } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { openTogether } from "../../../db/src/open-together";
import { createDatabasePool } from "../../../db/src/pool";
import { withOneFreeConnection } from "./one-free-connection";

const ACQUISITION_DEADLINE_MS = 12_000;

/** When pg hands an idle connection to whoever asked for one. */
async function nextTick() {
  const { promise, resolve } = Promise.withResolvers<null>();
  process.nextTick(() => resolve(null));
  await promise;
}

describe(createDatabasePool, () => {
  it("retires idle connections between requests while a transaction survives a long pause", async () => {
    const pool = createDatabasePool(process.env.DATABASE_URL);
    const transaction = await pool.connect();

    try {
      await transaction.query("BEGIN");
      const before = await transaction.query("SELECT txid_current()");
      const other = await pool.connect();
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      other.release();
      vi.advanceTimersByTime(2000);

      expect(pool.idleCount).toBe(0);

      vi.advanceTimersByTime(60_000);
      vi.useRealTimers();

      const next = await pool.query<{ ok: number }>("SELECT 1 AS ok");

      expect(next.rows).toStrictEqual([{ ok: 1 }]);

      const after = await transaction.query("SELECT txid_current()");

      expect(after.rows).toStrictEqual(before.rows);

      await transaction.query("COMMIT");
    } finally {
      vi.useRealTimers();
      transaction.release(true);
      await pool.end();
    }
  });

  it("keeps a signed-in learner's connection open, and none past the last release's wait", async () => {
    const pool = createDatabasePool(process.env.DATABASE_URL);
    const first = await pool.connect();
    const last = await pool.connect();

    try {
      vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
      // Who is signed in is known only once the session's own read has given its connection back.
      first.release();
      pool.keepWarm();
      await nextTick();
      vi.advanceTimersByTime(2000);
      const whileWarm = pool.idleCount;

      const again = await pool.connect();
      vi.advanceTimersByTime(400);
      again.release();
      vi.advanceTimersByTime(200);
      last.release();
      // `attachDatabasePool` keeps the function open for what it reads at the last release.
      vi.advanceTimersByTime(pool.options.idleTimeoutMillis ?? 0);

      expect({ afterward: pool.idleCount, whileWarm }).toStrictEqual({
        afterward: 0,
        whileWarm: 1,
      });
    } finally {
      vi.useRealTimers();
      await pool.end();
    }
  });

  it("rejects a starved real pool within a deadline and recovers after a release", async () => {
    const pool = createDatabasePool(process.env.DATABASE_URL);

    const connections = await Promise.allSettled(
      Array.from({ length: pool.options.max }, () => pool.connect()),
    );

    const held = connections.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );

    try {
      expect(held).toHaveLength(pool.options.max);

      const acquisition = pool.connect().then(
        (client) => {
          client.release();
          return { acquired: true };
        },
        (error: unknown) => ({ error }),
      );

      const { promise: deadline, resolve: deadlineReached } = Promise.withResolvers<string>();

      const watchdog = setTimeout(
        () => deadlineReached("acquisition kept waiting"),
        ACQUISITION_DEADLINE_MS,
      );

      try {
        expect(pool.waitingCount).toBe(1);

        const outcome = await Promise.race([acquisition, deadline]);

        expect(outcome).toMatchObject({
          error: expect.objectContaining({ message: "timeout exceeded when trying to connect" }),
        });

        expect(pool.waitingCount).toBe(0);

        held.pop()?.release();
        const result = await pool.query<{ ok: number }>("SELECT 1::int AS ok");

        expect(result.rows).toStrictEqual([{ ok: 1 }]);
        expect(pool.waitingCount).toBe(0);
      } finally {
        clearTimeout(watchdog);
      }
    } finally {
      held.forEach((client) => client.release());
      await pool.end();
    }
  });
});

describe("a write's transaction", () => {
  it("waits for a busy pool as long as a read does, instead of losing the write", async () => {
    const outcome = await withOneFreeConnection(async () => {
      const held = Promise.withResolvers<null>();
      const released = Promise.withResolvers<null>();

      const lastConnection = db.transaction(async (tx) => {
        await tx.execute(sql`SELECT 1`);
        held.resolve(null);
        await released.promise;
      });

      await held.promise;
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

      try {
        const write = Promise.allSettled([
          db.transaction((tx) =>
            tx.execute<{ ok: number }>(sql`SELECT 1 AS ok`).then(({ rows }) => rows),
          ),
        ]);

        await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
        vi.advanceTimersByTime(8000);
        vi.useRealTimers();
        released.resolve(null);
        return await write;
      } finally {
        vi.useRealTimers();
        released.resolve(null);
        await lastConnection;
      }
    });

    expect(outcome).toStrictEqual([{ status: "fulfilled", value: [{ ok: 1 }] }]);
  });
});

describe(openTogether, () => {
  const WORDS = "what a student wrote";

  it.each([true, false])(
    "keeps what somebody wrote out of an error (reading: %s)",
    async (isReadOnly) => {
      const settings = sql`SELECT set_config('app.school_id', '', true)`;

      const failed = await openTogether({ isReadOnly, settings }, () =>
        db.transaction((tx) => tx.execute(sql`SELECT ${WORDS}::uuid`)),
      ).catch((error: unknown) => error);

      expect(failed).toMatchObject({ cause: { message: expect.stringContaining("a value") } });
      expect(inspect((failed as Error).cause)).not.toContain(WORDS);
    },
  );
});
