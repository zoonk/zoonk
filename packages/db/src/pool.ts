import { createWriteStream, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { Pool } from "pg";
import { addOpenTogether } from "./open-together";

export const CONNECTION_TIMEOUT_MS = 10_000;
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

      // The pool's own `query()` (Prisma's reads) hands the client a callback; transactions await.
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

export function createDatabasePool(connectionString: string | undefined) {
  const building = process.env.NEXT_PHASE === "phase-production-build";
  /** Fluid reuses concurrent connections; bound both socket setup and waiting for a free client. */
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    max: building ? BUILD_MAX_CONNECTIONS : MAX_CONNECTIONS,
    // What a transaction asks for at once goes in one trip, and its answers come back in order.
    pipeline: true,
  });

  if (process.env.ZOONK_QUERY_LOG && !building) {
    logQueries(pool, process.env.ZOONK_QUERY_LOG);
  }

  addOpenTogether(pool);

  return pool;
}
