// Worktree setup imports this before a new worktree has dependencies, so it imports only from Node.
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { run } from "../worktree/postgres.mts";
import { openExclusiveLock } from "./exclusive-lock.mts";

const INPUTS = ["prisma.config.ts"];

const OUTPUTS = [
  "contract/contract.d.ts",
  "contract/contract.json",
  "contract/enum-names.json",
  "contract/enums.ts",
  "contract/models.ts",
  "metadata/schema.json",
].map((file) => join("src/generated", file));

const STAMP = "src/generated/.inputs";

export function prismaInputs(directory: string): string {
  const hash = createHash("sha256");
  const prisma = createRequire(join(directory, "package.json")).resolve("prisma/package.json");
  hash.update(realpathSync(prisma));
  hash.update(readFileSync(prisma));

  const sources = ["src/column-types", "src/contract"].flatMap((folder) =>
    readdirSync(join(directory, folder)).map((file) => join(folder, file)),
  );

  for (const file of [...INPUTS, ...sources.toSorted()]) {
    hash.update(`\0${file}\0`);
    hash.update(readFileSync(join(directory, file)));
  }

  return hash.digest("hex");
}

/** Prisma's command in a checkout's database package. */
export function prismaCommand(directory: string): string {
  const fromDatabase = createRequire(join(directory, "package.json"));
  const manifest = fromDatabase.resolve("prisma/package.json");
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- An installed package's manifest.
  const { bin }: { bin: { prisma: string } } = JSON.parse(readFileSync(manifest, "utf8"));
  return join(dirname(manifest), bin.prisma);
}

/**
 * Turbo runs `db:generate` before every build, typecheck, lint and test, so runs in one checkout
 * overlap: they take turns, and one whose inputs match the last generation leaves alone the files
 * another task is reading.
 */
export async function generatePrismaClient(worktree: string): Promise<"current" | "generated"> {
  const directory = join(worktree, "packages/db");
  const stamp = join(directory, STAMP);

  const lock = openExclusiveLock({
    lockPath: join(directory, "node_modules/.cache/zoonk/prisma-generate.lock"),
  });

  try {
    const inputs = prismaInputs(directory);

    const current =
      existsSync(stamp) &&
      readFileSync(stamp, "utf8") === inputs &&
      OUTPUTS.every((output) => existsSync(join(directory, output)));

    if (current) {
      return "current";
    }

    rmSync(stamp, { force: true });
    // Generation connects to no database, so a shell's URL for another checkout mustn't stop it.
    const { DATABASE_URL: _url, DATABASE_URL_UNPOOLED: _unpooled, ...env } = process.env;
    const node = (args: string[]) => run({ args, command: process.execPath, cwd: directory, env });
    await node(["src/column-types/write-contract-types.mts"]);
    await node([prismaCommand(directory), "contract", "emit"]);
    await node(["src/column-types/write-schema-metadata.mts"]);
    writeFileSync(stamp, inputs);
    return "generated";
  } finally {
    closeSync(lock);
  }
}

if (import.meta.main) {
  const result = await generatePrismaClient(join(import.meta.dirname, "../.."));

  process.stdout.write(
    result === "current"
      ? "Prisma client is current with the schema; skipped generating it.\n"
      : "Generated the Prisma client.\n",
  );
}
