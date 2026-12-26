import { closeDatabase } from "@zoonk/db";
import { cleanRestoredBackup } from "../src/schools/data/clean-restored-backup";

/**
 * `DATABASE_URL` is the restored copy's, which no app reads yet, and the argument is the moment the backup is
 * from. Run it with `pnpm --filter @zoonk/core schools:clean-backup 2027-03-01T04:00:00Z`, and connect the
 * apps only once it ends.
 */
const madeAt = new Date(process.argv[2] ?? "");

if (Number.isNaN(madeAt.getTime())) {
  throw new TypeError("Say when the backup is from, such as 2027-03-01T04:00:00Z.");
}

const { deletions, schools } = await cleanRestoredBackup({ madeAt });

process.stdout.write(`Deleted again: ${deletions}. Schools looked through: ${schools}.\n`);
await closeDatabase();
