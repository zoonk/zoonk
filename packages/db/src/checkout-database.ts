import { realpathSync } from "node:fs";
import { currentCheckout } from "#local-database";
import { isLinkedWorktree, worktreeDatabasePrefix } from "#local-database-names";
import { Client } from "pg";
import { parse } from "pg-connection-string";

const LOCAL_HOSTS = new Set(["127.0.0.1", "::1", "localhost"]);
const MISSING_DATABASE = "3D000";
/** A machine busy with parallel agents can take seconds to open a local connection. */
const CONNECT_TIMEOUT_MS = 30_000;

const PRISMA_COMMANDS = new Set([
  "contract",
  "db",
  "debug",
  "dev",
  "format",
  "generate",
  "init",
  "mcp",
  "migrate",
  "migration",
  "studio",
  "validate",
  "version",
]);

/** The database a worktree's URL names when it's one of the worktree's own copies. */
function ownDatabaseName({
  checkout,
  connectionString,
}: {
  checkout: string;
  connectionString: string;
}) {
  const { database, host } = parse(connectionString);
  const prefix = worktreeDatabasePrefix(realpathSync(checkout));
  const name = database ?? "";
  const local = !host || host.startsWith("/") || LOCAL_HOSTS.has(host.toLowerCase());

  return { local, name, own: name.startsWith(prefix), prefix };
}

/**
 * A `DATABASE_URL` in the shell outranks a worktree's env files, so it can send the worktree's
 * seeds, migrations and servers to another checkout's database. Remote hosts are left alone.
 */
export function requireCheckoutDatabase(
  connectionString: string,
  checkout = currentCheckout(),
): string {
  if (!isLinkedWorktree(checkout)) {
    return connectionString;
  }

  // pg's own parser, so query parameters such as `?host=` or `?port=` count as pg counts them.
  const { local, name, own, prefix } = ownDatabaseName({ checkout, connectionString });

  if (!local || own) {
    return connectionString;
  }

  throw new Error(
    `This worktree's database is ${prefix}dev, but DATABASE_URL or DATABASE_URL_UNPOOLED names the local database ${name}, which isn't this worktree's. Unset DATABASE_URL and DATABASE_URL_UNPOOLED in your shell, or run pnpm worktree:setup if the worktree has no database yet.`,
  );
}

/**
 * Whether a Prisma CLI run opens the database. `contract emit`, `migration plan` and help read none,
 * and turbo emits the contract before every build.
 */
export function opensDatabase(argv: string[]): boolean {
  if (argv.includes("--help") || argv.includes("-h")) {
    return false;
  }

  // The first command name, so a value such as `--config prisma.config.ts` isn't read as one.
  const index = argv.findIndex((argument) => PRISMA_COMMANDS.has(argument));
  const command = argv[index];

  if (command === "contract") {
    return argv[index + 1] === "infer";
  }

  return command === "db" || command === "migrate" || command === "studio";
}

/** The name of a local database, for a command that must never run against a deployed one. */
export function requireLocalDatabase(connectionString: string): string {
  const { database, host } = parse(connectionString);

  if (!database || (host && !host.startsWith("/") && !LOCAL_HOSTS.has(host.toLowerCase()))) {
    throw new Error("This command erases a database, so it runs only against a local one");
  }

  return database;
}

/**
 * Prisma creates a database it can't find, without the seed or the mark worktree setup gives a copy.
 * So a worktree's Prisma commands wait for setup to create the copy. An unreachable server is left
 * for Prisma to report.
 */
export async function requireSetUpDatabase(
  connectionString: string,
  checkout = currentCheckout(),
): Promise<void> {
  if (!isLinkedWorktree(checkout)) {
    return;
  }

  const { local, name, own } = ownDatabaseName({ checkout, connectionString });

  if (!local || !own) {
    return;
  }

  const client = new Client({ connectionString, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });

  try {
    await client.connect();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === MISSING_DATABASE) {
      throw new Error(
        `This worktree's database ${name} doesn't exist yet. Run pnpm worktree:setup from the worktree's root, which creates and seeds it, then run this again.`,
        { cause: error },
      );
    }

    return;
  }

  await client.end();
}
