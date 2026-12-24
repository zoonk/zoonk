import { executeSql, prisma, queryRows, sql } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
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

describe("dates on a connection", () => {
  it("reads right after a transaction left its connection writing dates another way", async () => {
    const birthday = new Date("2020-03-04T05:06:07.000Z");

    const read = await withOneFreeConnection(async () => {
      await prisma.transaction((tx) => executeSql(sql`SET DateStyle = 'SQL, DMY'`, tx));
      return queryRows(sql`SELECT ${birthday}::timestamp AS at`, { at: "pg/timestamp-date@1" });
    });

    expect(read).toStrictEqual([{ at: birthday }]);
  });
});

describe("a write's transaction", () => {
  it("waits for a busy pool as long as a read does, instead of losing the write", async () => {
    const outcome = await withOneFreeConnection(async () => {
      const held = Promise.withResolvers<null>();
      const released = Promise.withResolvers<null>();

      const lastConnection = prisma.transaction(async (tx) => {
        await queryRows(sql`SELECT 1`, {}, tx);
        held.resolve(null);
        await released.promise;
      });

      await held.promise;
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

      try {
        const write = Promise.allSettled([
          prisma.transaction((tx) => queryRows(sql`SELECT 1 AS ok`, { ok: "pg/int4@1" }, tx)),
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
