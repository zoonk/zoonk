/* oxlint-disable no-console -- This CLI prints how to use it. */
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  getDatabaseUrl,
  isLocalDevelopmentDatabase,
} from "../../packages/db/src/local-database.ts";
import { requireDevelopmentDatabase } from "../worktree/databases.mts";

const USAGE = `Usage: pnpm db:query "<sql>" ["<sql>"...] [psql options]

Runs SQL on this checkout's own development database, whose name no agent needs to look up.
\`pnpm db:query "\\d goals"\` describes a table; -At prints bare values and -f runs a file.`;

/** The options psql gives a value of its own, alone or after others (`-Atc`), so it isn't SQL here. */
const TAKES_VALUE =
  /^-\w*[cfFLoPRTv]$|^--(?:command|file|field-separator|log-file|output|pset|record-separator|set|table-attr|variable)$/u;

/** Bare arguments are statements; psql would read them as a database's name. */
function toPsqlArguments(given: string[]): string[] {
  return given.flatMap((argument, index) =>
    argument.startsWith("-") || TAKES_VALUE.test(given[index - 1] ?? "")
      ? [argument]
      : ["-c", argument],
  );
}

const given = process.argv.slice(2).filter((argument) => argument !== "--");

if (given.length === 0 || given.includes("--help")) {
  console.log(USAGE);
} else {
  const checkout = realpathSync(resolve(import.meta.dirname, "../.."));
  const environment = join(checkout, "packages/db/.env");

  // Setup and migrations read the primary checkout's server from here too; the shell's own value wins.
  if (existsSync(environment)) {
    process.loadEnvFile(environment);
  }

  const own = await requireDevelopmentDatabase(checkout);

  const url = own?.href ?? getDatabaseUrl();

  if (!isLocalDevelopmentDatabase(url)) {
    throw new Error(
      "DATABASE_URL names a database that isn't this machine's development one. Unset it in your shell, then run this again.",
    );
  }

  const { error, status } = spawnSync(
    "psql",
    [url, "-X", "-v", "ON_ERROR_STOP=1", ...toPsqlArguments(given)],
    { env: { ...process.env, PAGER: "" }, stdio: "inherit" },
  );

  if (error) {
    throw new Error("psql isn't on PATH. packages/db/local-databases.md says how to install it.", {
      cause: error,
    });
  }

  process.exitCode = status ?? 1;
}
