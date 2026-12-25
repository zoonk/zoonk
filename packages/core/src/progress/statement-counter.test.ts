import { createRequire } from "node:module";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";

type QueueClient = { query: (text: string) => Promise<unknown>; release: () => void };

type QueuePool = {
  connect: () => Promise<QueueClient>;
  end: () => Promise<void>;
  query: (text: string, values?: readonly unknown[]) => Promise<unknown>;
  waitingCount: number;
};

function createQueuePool(): QueuePool {
  const requireDatabaseDependency = createRequire(import.meta.resolve("@zoonk/db"));

  const { Pool } = requireDatabaseDependency("pg") as {
    Pool: new (options: { connectionString: string | undefined; max: number }) => QueuePool;
  };

  return new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
}

describe(countDatabaseStatements, () => {
  it("counts each INSERT, UPDATE, DELETE and MERGE once", async () => {
    const user = await userFixture();

    const counts = await countDatabaseStatements(() =>
      db.transaction(async (tx) => {
        await tx.insert(tables.userProgress).values({ userId: user.id });

        await tx
          .update(tables.userProgress)
          .set({ totalBrainPower: 10n })
          .where(eq(tables.userProgress.userId, user.id));

        await tx.execute(sql`MERGE INTO users USING (SELECT ${user.id}::uuid AS id) AS source
        ON users.id = source.id WHEN MATCHED THEN UPDATE SET name = 'Merged'`);

        await tx.delete(tables.userProgress).where(eq(tables.userProgress.userId, user.id));
      }),
    );

    expect(counts).toMatchObject({ statements: 6, writes: 4 });

    const updated = foundRow(await db.query.users.findFirst({ where: { id: user.id } }));

    expect(updated.name).toBe("Merged");

    await expect(
      db.query.userProgress.findFirst({ where: { userId: user.id } }),
    ).resolves.toBeUndefined();
  });

  it("counts a mutating CTE and ignores SQL words in literals and comments", async () => {
    const user = await userFixture();

    const counts = await countDatabaseStatements(() =>
      db.execute(
        sql`WITH changed AS (UPDATE users SET name = 'UPDATE; DELETE' WHERE id = ${user.id}::uuid RETURNING id) SELECT id FROM changed /* INSERT */`,
      ),
    );

    expect(counts).toMatchObject({ statements: 1, writes: 1 });

    const read = await countDatabaseStatements(() =>
      db.execute(sql`SELECT 'INSERT; UPDATE' AS text, $$DELETE; MERGE$$ AS literal /* UPDATE */`),
    );

    expect(read).toMatchObject({ statements: 1, writes: 0 });
  });

  it("counts a write even when its transaction rolls back", async () => {
    const user = await userFixture();

    const counts = await countDatabaseStatements(async () => {
      await expect(
        db.transaction(async (tx) => {
          await tx
            .update(tables.users)
            .set({ name: "Rolled back" })
            .where(eq(tables.users.id, user.id));

          throw new Error("Abort counted write");
        }),
      ).rejects.toThrow("Abort counted write");
    });

    expect(counts).toMatchObject({ statements: 3, writes: 1 });

    const unchanged = foundRow(await db.query.users.findFirst({ where: { id: user.id } }));

    expect(unchanged.name).toBe(user.name);
  });

  it("isolates concurrent callbacks while nested counts contribute to their parent", async () => {
    const user = await userFixture();

    const [read, write] = await Promise.all([
      countDatabaseStatements(() =>
        countDatabaseStatements(() => db.query.users.findFirst({ where: { id: user.id } })),
      ),
      countDatabaseStatements(() =>
        db
          .update(tables.users)
          .set({ name: "Concurrent" })
          .where(eq(tables.users.id, user.id))
          .returning()
          .then(foundRow),
      ),
    ]);

    expect(read).toMatchObject({ statements: 1, writes: 0 });
    expect(read.result).toMatchObject({ statements: 1, writes: 0 });
    expect(write).toMatchObject({ statements: 1, writes: 1 });
  });

  it("counts real queries queued behind a connection held outside the counter", async () => {
    const user = await userFixture();
    const pool = createQueuePool();

    try {
      const held = await pool.connect();
      const read = countDatabaseStatements(() => pool.query("SELECT 1"));

      const write = countDatabaseStatements(() =>
        pool.query("UPDATE users SET name = 'Queued write' WHERE id = $1::uuid", [user.id]),
      );

      const queued = pool.waitingCount;
      held.release();
      const [readCounts, writeCounts] = await Promise.all([read, write]);

      expect(queued).toBe(2);
      expect(readCounts).toMatchObject({ statements: 1, writes: 0 });
      expect(writeCounts).toMatchObject({ statements: 1, writes: 1 });

      const changed = foundRow(await db.query.users.findFirst({ where: { id: user.id } }));

      expect(changed.name).toBe("Queued write");
    } finally {
      await pool.end();
    }
  });
});
