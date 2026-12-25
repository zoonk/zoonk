import { randomUUID } from "node:crypto";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { connectToMigrate } from "../../../db/src/_migrations/connect-to-migrate";
import { lockChangedTables, retryWhileBusy } from "../../../db/src/_migrations/table-locks";
import { createDatabasePool } from "../../../db/src/pool";

type Client = Parameters<typeof lockChangedTables>[0];

/** Two tables an old release writes, one after the other, and a migration that changes them the other way around. */
async function makeTables() {
  const id = randomUUID().replaceAll("-", "");
  const [charges, holds] = [`charges_${id}`, `holds_${id}`];
  const pool = createDatabasePool(process.env.DATABASE_URL);

  onTestFinished(async () => {
    await pool.query(`DROP TABLE ${charges}, ${holds}`);
    await pool.end();
  });

  await pool.query(`CREATE TABLE ${charges} (n int); CREATE TABLE ${holds} (n int)`);
  const said = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const sql = `ALTER TABLE "${charges}" ADD COLUMN "more" int; ALTER TABLE "${holds}" ADD COLUMN "more" int;`;

  async function attempt(client: Client, first: readonly string[]) {
    await client.query("BEGIN");

    try {
      await lockChangedTables(client, { first, sql });
      await client.query(sql);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  return {
    charges,
    countMore: async () => {
      const { rows } = await pool.query(
        "SELECT FROM information_schema.columns WHERE table_name = ANY($1) AND column_name = 'more'",
        [[charges, holds]],
      );

      return rows.length;
    },
    holds,
    migrate: async () => {
      const client = await connectToMigrate(process.env.DATABASE_URL ?? "");

      try {
        await retryWhileBusy((first) => attempt(client, first));
      } finally {
        await client.end();
      }
    },
    pool,
    said,
    /** Half way through a write of the old release, and over whatever the test finds. */
    startOldWrite: async () => {
      const old = await pool.connect();
      onTestFinished(() => old.release(true));
      await old.query("BEGIN");
      await old.query(`INSERT INTO ${holds} VALUES (1)`);
      return old;
    },
  };
}

/** The migration has met the old write and said which table it couldn't have. */
async function migrateBeside({
  holds,
  migrate,
  said,
  startOldWrite,
}: Awaited<ReturnType<typeof makeTables>>) {
  const old = await startOldWrite();
  const migrating = migrate();

  await vi.waitFor(() => expect(said).toHaveBeenCalledWith(expect.stringContaining(holds)), {
    timeout: 5000,
  });

  return { migrating, old };
}

describe("a migration while the release before it still writes", () => {
  it("lets go of what somebody half way through a write needs, and then goes in whole", async () => {
    const tables = await makeTables();
    const { charges, countMore, pool } = tables;
    const { migrating, old } = await migrateBeside(tables);

    // It holds nothing between two attempts, so nobody else waits for the one who's slow.
    await pool.query(`INSERT INTO ${charges} VALUES (1)`);

    await expect(countMore()).resolves.toBe(0);

    await old.query(`INSERT INTO ${charges} VALUES (2)`);
    await old.query("COMMIT");
    await migrating;

    await expect(countMore()).resolves.toBe(2);
    await expect(pool.query(`SELECT n FROM ${charges}`)).resolves.toHaveProperty("rowCount", 2);
  });

  it("starts the next attempt with the table it couldn't have", async () => {
    const tables = await makeTables();
    const { holds, pool } = tables;
    const { migrating, old } = await migrateBeside(tables);

    // The second one waits for `holds` with nothing in its hands, so it can't stop who has it.
    const readHeld = async () => {
      const { rows } = await pool.query<{ held: string }>(
        `SELECT count(held.relation)::text AS held FROM pg_locks waits
        LEFT JOIN pg_locks held ON held.pid = waits.pid AND held.granted AND held.mode = 'AccessExclusiveLock' AND held.locktype = 'relation'
        WHERE NOT waits.granted AND waits.relation = $1::regclass GROUP BY waits.pid`,
        [holds],
      );

      return rows;
    };

    await vi.waitFor(() => expect(readHeld()).resolves.toStrictEqual([{ held: "0" }]), {
      interval: 5,
      timeout: 5000,
    });

    await old.query("COMMIT");
    await migrating;
  });

  it("fails at once for what waiting doesn't mend", async () => {
    const { said } = await makeTables();

    await expect(
      retryWhileBusy(() => Promise.reject(new Error("A column is missing"))),
    ).rejects.toThrow("A column is missing");

    expect(said).not.toHaveBeenCalled();
  });
});
