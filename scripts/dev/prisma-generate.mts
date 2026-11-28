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
import { join } from "node:path";
import { run } from "../worktree/postgres.mts";
import { openExclusiveLock } from "./exclusive-lock.mts";

const INPUTS = ["prisma.config.ts", "src/prisma/generate-metadata.mts"];
const OUTPUTS = ["src/generated/prisma/client.ts", "src/generated/metadata/schema.json"];
const STAMP = "src/generated/.inputs";

/** What the generated client is made from: the schema, the generators and the installed Prisma. */
export function prismaInputs(directory: string): string {
  const hash = createHash("sha256");
  const prisma = createRequire(join(directory, "package.json")).resolve("prisma/package.json");
  hash.update(realpathSync(prisma));
  hash.update(readFileSync(prisma));

  const schemas = readdirSync(join(directory, "src/prisma"), { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".prisma"))
    .map((file) => join("src/prisma", file))
    .toSorted();

  for (const file of [...INPUTS, ...schemas]) {
    hash.update(`\0${file}\0`);
    hash.update(readFileSync(join(directory, file)));
  }

  return hash.digest("hex");
}

/**
 * Turbo runs `db:generate` before every build, typecheck, lint and test, and two at once in one
 * checkout used to rewrite the client while the other read it. Generations take turns, and one
 * whose inputs match the last finished generation leaves the files alone.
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
    const cli = createRequire(join(directory, "package.json")).resolve("prisma/build/index.js");
    await run({ args: [cli, "generate"], command: process.execPath, cwd: directory, env });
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
