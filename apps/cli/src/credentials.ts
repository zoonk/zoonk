import { chmodSync, closeSync, existsSync, fchmodSync, mkdirSync, openSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";
import { CliError } from "./errors.ts";
import { type Program } from "./program.ts";

/**
 * `maybeRotatedAt`: when a refresh whose answer never arrived was sent, so the server may have
 * rotated `refreshToken` already. `replaySeconds`: how long the server answers a rotated refresh
 * token with the same new pair, as its last token response said.
 */
export type StoredLogin = {
  accessToken: string;
  expiresAt: number;
  maybeRotatedAt?: number;
  refreshToken: string;
  replaySeconds?: number;
};

export type LoginPlace = { file: string; origin: string; program: Program };

type StoredPlace = Omit<LoginPlace, "program">;

type LoginChange<T> = { result: T; save?: StoredLogin | null };

const PLAIN_TOKEN_PATTERN = /^[\w\-.~+/]+=*$/u;
const OWNER_ONLY_DIRECTORY = 0o700;
const OWNER_ONLY_FILE = 0o600;
const BUSY_TIMEOUT_MS = 30_000;
const SQLITE_BUSY = 5;
const SQLITE_SIDE_FILE_SUFFIXES = ["-journal", "-wal", "-shm"];

const CREATE_LOGINS = `
  CREATE TABLE IF NOT EXISTS logins (
    origin TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    maybe_rotated_at INTEGER,
    replay_seconds INTEGER
  ) STRICT`;

/** Columns added after the table first shipped, which files made before them lack. */
const ADDED_COLUMNS = ["maybe_rotated_at", "replay_seconds"];

const SELECT_LOGIN = `
  SELECT access_token, refresh_token, expires_at, maybe_rotated_at, replay_seconds
  FROM logins WHERE origin = ?`;

const UPSERT_LOGIN = `
  INSERT INTO logins (
    origin, access_token, refresh_token, expires_at, maybe_rotated_at, replay_seconds
  )
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT (origin) DO UPDATE SET
    access_token = excluded.access_token,
    refresh_token = excluded.refresh_token,
    expires_at = excluded.expires_at,
    maybe_rotated_at = excluded.maybe_rotated_at,
    replay_seconds = excluded.replay_seconds`;

export function credentialsPath(environment: NodeJS.ProcessEnv, { credentials }: Program): string {
  const configHome = environment.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(configHome, "zoonk", credentials);
}

/** RFC 6750's token characters, so a token can't break a header or a line of output. */
export function isPlainToken(value: unknown): value is string {
  return typeof value === "string" && PLAIN_TOKEN_PATTERN.test(value);
}

function toStoredLogin(row: Record<string, SQLOutputValue> | undefined): StoredLogin | null {
  if (
    !row ||
    !isPlainToken(row.access_token) ||
    !isPlainToken(row.refresh_token) ||
    typeof row.expires_at !== "number"
  ) {
    return null;
  }

  const login = {
    accessToken: row.access_token,
    expiresAt: row.expires_at,
    refreshToken: row.refresh_token,
  };

  return {
    ...login,
    ...(typeof row.maybe_rotated_at === "number" && { maybeRotatedAt: row.maybe_rotated_at }),
    ...(typeof row.replay_seconds === "number" && { replaySeconds: row.replay_seconds }),
  };
}

/**
 * File modes apply only when a file is created, and SQLite's side files copy the database's mode,
 * so an older folder, database or side file with looser permissions is tightened on every open.
 */
function restrictToOwner(file: string) {
  const directory = dirname(file);

  mkdirSync(directory, { mode: OWNER_ONLY_DIRECTORY, recursive: true });
  chmodSync(directory, OWNER_ONLY_DIRECTORY);

  const descriptor = openSync(file, "a", OWNER_ONLY_FILE);
  fchmodSync(descriptor, OWNER_ONLY_FILE);
  closeSync(descriptor);

  SQLITE_SIDE_FILE_SUFFIXES.map((suffix) => `${file}${suffix}`)
    .filter((sideFile) => existsSync(sideFile))
    .forEach((sideFile) => chmodSync(sideFile, OWNER_ONLY_FILE));
}

function hasColumn(database: DatabaseSync, name: string): boolean {
  return database
    .prepare("SELECT name FROM pragma_table_info('logins')")
    .all()
    .some((column) => column.name === name);
}

/** An older file gets the newer columns on its next open, from whichever command opens it first. */
function addMissingColumns(database: DatabaseSync) {
  for (const name of ADDED_COLUMNS.filter((column) => !hasColumn(database, column))) {
    try {
      database.exec(`ALTER TABLE logins ADD COLUMN ${name} INTEGER`);
    } catch (error) {
      if (!hasColumn(database, name)) {
        throw error;
      }
    }
  }
}

function openCredentials(file: string): DatabaseSync {
  restrictToOwner(file);

  const database = new DatabaseSync(file, { timeout: BUSY_TIMEOUT_MS });
  database.exec(CREATE_LOGINS);

  addMissingColumns(database);

  return database;
}

function selectLogin(database: DatabaseSync, origin: string): StoredLogin | null {
  return toStoredLogin(database.prepare(SELECT_LOGIN).get(origin));
}

function writeLogin({
  database,
  login,
  origin,
}: {
  database: DatabaseSync;
  login: StoredLogin | null;
  origin: string;
}) {
  if (!login) {
    database.prepare("DELETE FROM logins WHERE origin = ?").run(origin);
    return;
  }

  database
    .prepare(UPSERT_LOGIN)
    .run(
      origin,
      login.accessToken,
      login.refreshToken,
      login.expiresAt,
      login.maybeRotatedAt ?? null,
      login.replaySeconds ?? null,
    );
}

function isBusy(error: unknown): boolean {
  return error instanceof Error && "errcode" in error && error.errcode === SQLITE_BUSY;
}

function beginImmediate(database: DatabaseSync) {
  try {
    database.exec("BEGIN IMMEDIATE");
  } catch (error) {
    if (isBusy(error)) {
      throw new CliError("Another zoonk command is renewing the login; try again.");
    }

    throw error;
  }
}

export function readLogin({ file, origin }: StoredPlace): StoredLogin | null {
  const database = openCredentials(file);

  try {
    return selectLogin(database, origin);
  } finally {
    database.close();
  }
}

/**
 * Every read-then-write of a login, refresh or revocation included, runs in one `BEGIN IMMEDIATE`
 * transaction, so two commands never send the same refresh token. SQLite's lock lasts as long as
 * its holder, even a suspended one, and ends when the holder's process does. `save: null` removes
 * the login.
 */
export async function changeLogin<T>({
  change,
  file,
  origin,
}: StoredPlace & { change: (stored: StoredLogin | null) => Promise<LoginChange<T>> }): Promise<T> {
  const database = openCredentials(file);

  try {
    beginImmediate(database);

    const { result, save } = await change(selectLogin(database, origin));

    if (save !== undefined) {
      writeLogin({ database, login: save, origin });
    }

    database.exec("COMMIT");
    return result;
  } catch (error) {
    if (database.isTransaction) {
      database.exec("ROLLBACK");
    }

    throw error;
  } finally {
    database.close();
  }
}

export function saveLogin({ file, login, origin }: StoredPlace & { login: StoredLogin }) {
  return changeLogin({ change: async () => ({ result: login, save: login }), file, origin });
}
