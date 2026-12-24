import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { readNewestMigration } from "../../packages/db/src/newest-migration.ts";

/** The contract and its migrations are written apart, so one can change without the other. */
const contractPath = resolve(
  import.meta.dirname,
  "../../packages/db/src/generated/contract/contract.json",
);

// oxlint-disable-next-line typescript/no-unsafe-assignment -- The file Prisma wrote.
const contract: { storage: { storageHash: string } } = JSON.parse(
  readFileSync(contractPath, "utf8"),
);

const { name, to } = readNewestMigration();

if (to !== contract.storage.storageHash) {
  process.stderr.write(
    `packages/db/src/contract changed after its newest migration, ${name}. Run \`pnpm --filter @zoonk/db db:migrate --name <what-changed>\`, which plans the migration and applies it to your database, and commit both.\n`,
  );

  process.exitCode = 1;
}
