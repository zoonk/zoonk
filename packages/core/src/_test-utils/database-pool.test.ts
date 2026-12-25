import { db, sql } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { keepAwakeUntilIdle } from "../../../db/src/keep-awake";
import { createDatabasePool } from "../../../db/src/pool";
import { withOneFreeConnection } from "./one-free-connection";

const ACQUISITION_DEADLINE_MS = 12_000;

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

describe(keepAwakeUntilIdle, () => {
  it("holds a request open only while none has a connection, until the last one closes", async () => {
    const waitUntil = vi.fn<(held: Promise<unknown>) => void>();
    // Where Vercel's runtime puts a request's own `waitUntil`.
    vi.stubGlobal(Symbol.for("@vercel/request-context"), { get: () => ({ waitUntil }) });

    const pool = createDatabasePool(process.env.DATABASE_URL);
    keepAwakeUntilIdle(pool);

    const working = await pool.connect();

    try {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      await pool.query("SELECT 1");

      expect(waitUntil).not.toHaveBeenCalled();

      working.release();

      expect(waitUntil).toHaveBeenCalledOnce();

      const held = vi.fn();
      void waitUntil.mock.lastCall?.[0].then(held);
      await vi.advanceTimersByTimeAsync(2000);

      expect(pool.totalCount).toBe(0);
      expect(held).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(100);

      expect(held).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      await pool.end();
    }
  });
});
