import { createWriteStream, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { logWarning } from "@zoonk/utils/logger";
import { DatabaseError, Pool, defaults, types } from "pg";

const CONNECTION_TIMEOUT_MS = 10_000;
const MAX_CONNECTIONS = 10;

/**
 * `attachDatabasePool` keeps a function billed while pg's idle timer runs. Two seconds spans
 * the common 1.7s gap between lesson requests without waiting through a six-second poll.
 */
const IDLE_TIMEOUT_MS = 2000;

/**
 * `next build` prerenders on many workers, each with its own pool: at 10 connections each, their
 * first queries can overflow Postgres's accept queue and fail the build.
 */
const BUILD_MAX_CONNECTIONS = 2;

/** Our timestamps are UTC with no zone. pg writes a Date in the machine's zone unless told. */
defaults.parseInputDatesAsUTC = true;

const { DATE, INT8, TIMESTAMP } = types.builtins;

const readers = new Map<number, (value: string) => unknown>([
  [DATE, (value) => new Date(value)],
  [INT8, BigInt],
  [TIMESTAMP, (value) => new Date(`${value.replace(" ", "T")}Z`)],
]);

/** How `db.execute` reads raw SQL. Drizzle's own queries read each column by its schema. */
const rawTypes = {
  getTypeParser: (id: number, format?: "binary" | "text"): ((value: string) => unknown) =>
    // oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-enum-assignment -- pg types a type's id as its own list, and what a reader returns as `any`.
    (format !== "binary" && readers.get(id)) || types.getTypeParser(id, format),
};

type Run = (...args: unknown[]) => unknown;

function sqlOf(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }

  return value && typeof value === "object" && "text" in value && typeof value.text === "string"
    ? value.text
    : undefined;
}

function rowCountOf(value: unknown): number | null {
  return value &&
    typeof value === "object" &&
    "rowCount" in value &&
    typeof value.rowCount === "number"
    ? value.rowCount
    : null;
}

type Settle = (error: unknown, value?: unknown) => void;

/** Calls `watch` as each query is sent, and what it returns before the caller hears how the query went. */
function watchQueries(pool: Pool, watch: (query: unknown) => Settle) {
  pool.on("connect", (client) => {
    const run = client.query.bind(client) as Run;

    const query: Run = (...args) => {
      const settle = watch(args[0]);

      // The pool's own `query()` hands the client a callback; transactions await.
      const callback = args.at(-1);

      if (typeof callback === "function") {
        return run(...args.slice(0, -1), (error: unknown, value: unknown) => {
          settle(error, value);
          Reflect.apply(callback, undefined, [error, value]);
        });
      }

      const result = run(...args);

      if (result instanceof Promise) {
        result.then((value) => settle(null, value), settle);
      }

      return result;
    };

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same overloads, watched.
    client.query = query as typeof client.query;
  });
}

/**
 * PostgreSQL quotes the row it refused in an error's `detail` and `where`, and so a learner's words. A
 * server prints an error nobody caught whole, so it leaves here without them.
 */
function dropQuotedValues(error: unknown) {
  if (error instanceof DatabaseError) {
    delete error.detail;
    delete error.where;
  }
}

/** For `pnpm verify:pages --queries` only: it logs SQL and timings, never parameters. */
function logQueries(pool: Pool, file: string) {
  mkdirSync(dirname(file), { recursive: true });
  const log = createWriteStream(file, { fd: openSync(file, "a") });
  log.write('{"queryLog":"ready"}\n');

  watchQueries(pool, (query) => {
    const sql = sqlOf(query);
    const at = performance.timeOrigin + performance.now();
    const started = performance.now();

    return (error, value) => {
      if (!error) {
        log.write(
          `${JSON.stringify({ at, ms: performance.now() - started, rows: rowCountOf(value), sql })}\n`,
        );
      }
    };
  });
}

export function createDatabasePool(connectionString: string | undefined) {
  const building = process.env.NEXT_PHASE === "phase-production-build";
  /** Fluid reuses concurrent connections; bound both socket setup and waiting for a free client. */
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    max: building ? BUILD_MAX_CONNECTIONS : MAX_CONNECTIONS,
    types: rawTypes,
  });

  // A connection the server dropped while idle. pg has already let go of it, and without a listener the
  // error would end the process.
  pool.on("error", (error) => {
    logWarning("An idle database connection was dropped", error);
  });

  watchQueries(pool, () => dropQuotedValues);

  if (process.env.ZOONK_QUERY_LOG && !building) {
    logQueries(pool, process.env.ZOONK_QUERY_LOG);
  }

  return pool;
}
