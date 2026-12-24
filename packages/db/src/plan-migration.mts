import { readNewestMigration } from "./newest-migration.ts";
import { runNode, runPrisma } from "./run-prisma.mts";

/**
 * Plans the migration from the newest one here to the contract as it's written now, then applies it to
 * this checkout's development database: `pnpm --filter @zoonk/db db:migrate --name add-a-column`.
 */
const { name } = readNewestMigration();
runNode(["../../scripts/dev/prisma-generate.mts"]);
runPrisma(["migration", "plan", "--from", `src/migrations/app/${name}`, ...process.argv.slice(2)]);
runPrisma(["db", "migrate", "--no-advance-ref"]);
