import { createRequire } from "node:module";
import { prisma } from "@zoonk/db";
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
      prisma.$transaction(async (tx) => {
        await tx.userProgress.create({ data: { userId: user.id } });

        await tx.userProgress.update({
          data: { totalBrainPower: 10n },
          where: { userId: user.id },
        });

        await tx.$executeRaw`MERGE INTO users USING (SELECT ${user.id}::uuid AS id) AS source
        ON users.id = source.id WHEN MATCHED THEN UPDATE SET name = 'Merged'`;

        await tx.userProgress.delete({ where: { userId: user.id } });
      }),
    );

    expect(counts).toMatchObject({ statements: 6, writes: 4 });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    expect(updated.name).toBe("Merged");

    await expect(
      prisma.userProgress.findUnique({ where: { userId: user.id } }),
    ).resolves.toBeNull();
  });

  it("counts a mutating CTE and ignores SQL words in literals and comments", async () => {
    const user = await userFixture();

    const counts = await countDatabaseStatements(
      () =>
        prisma.$queryRaw`WITH changed AS (UPDATE users SET name = 'UPDATE; DELETE' WHERE id = ${user.id}::uuid RETURNING id) SELECT id FROM changed /* INSERT */`,
    );

    expect(counts).toMatchObject({ statements: 1, writes: 1 });

    const read = await countDatabaseStatements(
      () =>
        prisma.$queryRaw`SELECT 'INSERT; UPDATE' AS text, $$DELETE; MERGE$$ AS literal /* UPDATE */`,
    );

    expect(read).toMatchObject({ statements: 1, writes: 0 });
  });

  it("counts a write even when its transaction rolls back", async () => {
    const user = await userFixture();

    const counts = await countDatabaseStatements(async () => {
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.user.update({ data: { name: "Rolled back" }, where: { id: user.id } });
          throw new Error("Abort counted write");
        }),
      ).rejects.toThrow("Abort counted write");
    });

    expect(counts).toMatchObject({ statements: 3, writes: 1 });

    const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    expect(unchanged.name).toBe(user.name);
  });

  it("isolates concurrent callbacks while nested counts contribute to their parent", async () => {
    const user = await userFixture();

    const [read, write] = await Promise.all([
      countDatabaseStatements(() =>
        countDatabaseStatements(() => prisma.user.findUnique({ where: { id: user.id } })),
      ),
      countDatabaseStatements(() =>
        prisma.user.update({ data: { name: "Concurrent" }, where: { id: user.id } }),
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

      const changed = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

      expect(changed.name).toBe("Queued write");
    } finally {
      await pool.end();
    }
  });
});
