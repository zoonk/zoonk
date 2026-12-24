import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

type Migration = { from: string | null; name: string; to: string };

/**
 * The migration the others lead to. Names carry only a minute, so they can't say which came last: each
 * migration names the contract it starts from, and nothing starts from the newest one's.
 */
export function readNewestMigration(source = import.meta.dirname): Migration {
  const directory = join(source, "migrations/app");

  const migrations = readdirSync(directory)
    .filter((name) => /^\d/u.test(name))
    .map((name): Migration => {
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- A file Prisma writes.
      const { from, to }: Omit<Migration, "name"> = JSON.parse(
        readFileSync(join(directory, name, "migration.json"), "utf8"),
      );

      return { from, name, to };
    });

  const ends = migrations.filter(({ to }) => !migrations.some(({ from }) => from === to));
  const [newest] = ends;

  if (!newest || ends.length > 1) {
    throw new Error(
      `Migrations must form one line, and these end apart: ${ends.map(({ name }) => name).join(", ")}. After merging another branch's migration, delete yours and plan it again with \`pnpm --filter @zoonk/db db:migrate --name <what-changed>\`.`,
    );
  }

  return newest;
}
