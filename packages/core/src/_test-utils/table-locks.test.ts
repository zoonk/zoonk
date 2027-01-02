import { randomUUID } from "node:crypto";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { connectToMigrate } from "../../../db/src/_migrations/connect-to-migrate";
import { lockChangedTables, retryWhileBusy } from "../../../db/src/_migrations/table-locks";
import { createDatabasePool } from "../../../db/src/pool";
import { getTestOwnerUrl } from "../../../db/src/test-environment";

type Client = Parameters<typeof lockChangedTables>[0];

/** Two tables an old release writes, one after the other, and a migration that changes them the other way around. */
async function makeTables() {
  const id = randomUUID().replaceAll("-", "");
  const [charges, holds] = [`charges_${id}`, `holds_${id}`];
  const pool = createDatabasePool(getTestOwnerUrl());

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

  async function migrate() {
    const client = await connectToMigrate(getTestOwnerUrl());

    try {
      await retryWhileBusy((first) => attempt(client, first));
    } finally {
      await client.end();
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
    /** The migration has let go once, with the old release half way through a write that ends with the test. */
    meetOldWrite: async () => {
      const old = await pool.connect();
      onTestFinished(() => old.release(true));
      await old.query("BEGIN");
      await old.query(`INSERT INTO ${holds} VALUES (1)`);
      const migrating = migrate();

      await vi.waitFor(() => expect(said).toHaveBeenCalledWith(expect.stringContaining(holds)), {
        timeout: 5000,
      });

      return { migrating, old };
    },
    migrate,
    pool,
    said,
  };
}

describe("a migration while the release before it still writes", () => {
  it("lets go of what somebody half way through a write needs, and then goes in whole", async () => {
    const { charges, countMore, meetOldWrite, pool } = await makeTables();
    const { migrating, old } = await meetOldWrite();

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
    const { holds, meetOldWrite, pool } = await makeTables();
    const { migrating, old } = await meetOldWrite();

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

  it("never costs somebody their write, even one PostgreSQL would cancel at the first sign of a deadlock", async () => {
    const { charges, countMore, holds, migrate, pool } = await makeTables();
    const migrated = new AbortController();

    async function keepWriting() {
      const old = await pool.connect();
      onTestFinished(() => old.release(true));
      await old.query("SET deadlock_timeout = '1ms'");

      while (!migrated.signal.aborted) {
        // oxlint-disable-next-line no-await-in-loop -- One write after another, as a learner makes them.
        await old.query(`BEGIN; INSERT INTO ${holds} VALUES (1)`);
        // oxlint-disable-next-line no-await-in-loop -- The second half of the same write.
        await old.query(`INSERT INTO ${charges} VALUES (1); COMMIT`);
      }
    }

    const migrating = migrate().finally(() => migrated.abort());

    await Promise.all([migrating, keepWriting(), keepWriting(), keepWriting()]);

    await expect(countMore()).resolves.toBe(2);
  });

  it("fails at once for what waiting doesn't mend", async () => {
    const { said } = await makeTables();

    await expect(
      retryWhileBusy(() => Promise.reject(new Error("A column is missing"))),
    ).rejects.toThrow("A column is missing");

    expect(said).not.toHaveBeenCalled();
  });
});
