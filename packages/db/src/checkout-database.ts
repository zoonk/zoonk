import { realpathSync } from "node:fs";
import { currentCheckout } from "#local-database";
import { isLinkedWorktree, worktreeDatabasePrefix } from "#local-database-names";
import { Client } from "pg";
import { parse } from "pg-connection-string";

const LOCAL_HOSTS = new Set(["127.0.0.1", "::1", "localhost"]);
const MISSING_DATABASE = "3D000";
/** A machine busy with parallel agents can take seconds to open a local connection. */
const CONNECT_TIMEOUT_MS = 30_000;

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

async function createDatabase({
  connectionString,
  name,
}: {
  connectionString: string;
  name: string;
}): Promise<void> {
  const server = new URL(connectionString);
  server.pathname = "/postgres";
  const client = new Client({ connectionString: server.href });
  await client.connect();

  try {
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
  } finally {
    await client.end();
  }
}

/**
 * Creates a missing local database, such as the primary checkout's or CI's. A worktree's copy waits for
 * its setup, which also seeds it and marks it as the worktree's.
 */
export async function requireDatabase(
  connectionString: string,
  checkout = currentCheckout(),
): Promise<void> {
  const { local, name, own } = ownDatabaseName({ checkout, connectionString });
  const client = new Client({ connectionString, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });

  try {
    await client.connect();
    await client.end();
  } catch (error) {
    if (
      !local ||
      !(error instanceof Error) ||
      !("code" in error) ||
      error.code !== MISSING_DATABASE
    ) {
      throw error;
    }

    if (isLinkedWorktree(checkout) && own) {
      throw new Error(
        `This worktree's database ${name} doesn't exist yet. Run pnpm worktree:setup from the worktree's root, which creates and seeds it, then run this again.`,
        { cause: error },
      );
    }

    await createDatabase({ connectionString, name });
  }
}

export function isLocalDatabase(connectionString: string): boolean {
  return ownDatabaseName({ checkout: currentCheckout(), connectionString }).local;
}
