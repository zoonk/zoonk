import { prisma } from "@zoonk/db";
import { cleanRestoredBackup } from "../src/schools/data/clean-restored-backup";

/**
 * `DATABASE_URL` is the restored copy's, which no app reads yet. Run it with
 * `pnpm --filter @zoonk/core schools:clean-backup`, and connect the apps only once it ends.
 */
const { deletions, schools } = await cleanRestoredBackup();

process.stdout.write(`Deleted again: ${deletions}. Schools looked through: ${schools}.\n`);
await prisma.$disconnect();
