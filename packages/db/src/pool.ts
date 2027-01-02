import { createWriteStream, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { logWarning } from "@zoonk/utils/logger";
import { Client, DatabaseError, Pool, defaults, types } from "pg";
import { addOpenTogether } from "./open-together";
import { startQueryTimer } from "./query-timer";

const CONNECTION_TIMEOUT_MS = 10_000;
const MAX_CONNECTIONS = 10;

/**
 * `keepAwakeUntilIdle` keeps a function billed until pg closes its idle connections. Someone signed
 * in, or a guest partway through a lesson, is likely back within seconds, so this spans the usual gap
 * between lesson requests, and is shorter than a poll's.
 */
const WARM_MS = 2500;

/** Everyone else reads a page once, as crawlers do: this spans only the work between its own queries. */
const IDLE_TIMEOUT_MS = 25;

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

/** For `pnpm verify:pages --queries` only: it logs SQL and timings, never parameters. */
function logQueries(pool: Pool, file: string) {
  mkdirSync(dirname(file), { recursive: true });
  const log = createWriteStream(file, { fd: openSync(file, "a") });
  log.write('{"queryLog":"ready"}\n');

  pool.on("connect", (client) => {
    const run = client.query.bind(client) as Run;

    const query: Run = (...args) => {
      const sql = sqlOf(args[0]);
      const at = performance.timeOrigin + performance.now();
      const started = performance.now();

      const write = (value: unknown) =>
        log.write(
          `${JSON.stringify({ at, ms: performance.now() - started, rows: rowCountOf(value), sql })}\n`,
        );

      // The pool's own `query()` hands the client a callback; transactions await.
      const callback = args.at(-1);

      if (typeof callback === "function") {
        return run(...args.slice(0, -1), (error: unknown, value: unknown) => {
          if (!error) {
            write(value);
          }

          Reflect.apply(callback, undefined, [error, value]);
        });
      }

      const result = run(...args);

      if (result instanceof Promise) {
        result.then(write, () => null);
      }

      return result;
    };

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same overloads, timed.
    client.query = query as typeof client.query;
  });
}

/** How PostgreSQL's codes start for a value that doesn't fit its type: their message quotes the value. */
const BAD_VALUE = "22";
const QUOTED = /".*"/su;

/**
 * PostgreSQL quotes the row it refused in an error's `detail` and `where`, and so a learner's words. A
 * server prints an error nobody caught whole, so it leaves here without them.
 */
function dropQuotedValues(error: unknown) {
  if (!(error instanceof DatabaseError)) {
    return;
  }

  delete error.detail;
  delete error.where;

  if (error.code?.startsWith(BAD_VALUE)) {
    const { message } = error;
    error.message = message.replace(QUOTED, "a value");
    error.stack = error.stack?.replace(message, () => error.message);
  }
}

class PrivateClient extends Client {
  override query(...args: unknown[]): never {
    // oxlint-disable-next-line typescript/unbound-method -- `Reflect.apply` passes `this`.
    const run: Run = (...query) => Reflect.apply(super.query, this, query);
    const callback = args.at(-1);
    const stopTimer = startQueryTimer(sqlOf(args[0]));

    const end = (error?: unknown) => {
      dropQuotedValues(error);
      stopTimer?.(error);
    };

    // The pool's own `query()` hands the client a callback; transactions await.
    const sent =
      typeof callback === "function"
        ? run(...args.slice(0, -1), (error: unknown, value: unknown) => {
            end(error);
            Reflect.apply(callback, undefined, [error, value]);
          })
        : run(...args);

    const result =
      sent instanceof Promise
        ? sent.then(
            (value: unknown) => {
              end();
              return value;
            },
            (error: unknown) => {
              end(error);
              throw error;
            },
          )
        : sent;

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What the driver returns, for each of its overloads.
    return result as never;
  }
}

export function createDatabasePool(
  connectionString: string | undefined,
  { idleMs = IDLE_TIMEOUT_MS }: { idleMs?: number } = {},
) {
  const building = process.env.NEXT_PHASE === "phase-production-build";
  /** Fluid reuses concurrent connections; bound both socket setup and waiting for a free client. */
  const pool = new Pool({
    Client: PrivateClient,
    connectionString,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: idleMs,
    max: building ? BUILD_MAX_CONNECTIONS : MAX_CONNECTIONS,
    pipeline: true,
    types: rawTypes,
  });

  let warmUntil = 0;

  // Read as each connection goes idle, by pg for its timer and then by `keepAwakeUntilIdle` for how
  // long to stay open. One deadline that only moves later keeps every timer inside the last wait, so
  // no function is paused with a connection still open.
  Object.defineProperty(pool.options, "idleTimeoutMillis", {
    get: () => Math.max(idleMs, warmUntil - performance.now()),
  });

  const keepWarm = () => {
    warmUntil = performance.now() + WARM_MS;

    // A connection that's idle already, as the session's own read leaves it, closes by the deadline it
    // found. Taking it and giving it back finds this one.
    if (pool.idleCount > 0) {
      pool.connect((_error, client) => client?.release());
    }
  };

  // A connection the server dropped while idle. pg has already let go of it, and without a listener the
  // error would end the process.
  pool.on("error", (error) => {
    logWarning("An idle database connection was dropped", error);
  });

  if (process.env.ZOONK_QUERY_LOG && !building) {
    logQueries(pool, process.env.ZOONK_QUERY_LOG);
  }

  addOpenTogether(pool);

  return Object.assign(pool, { keepWarm });
}
