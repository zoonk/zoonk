import { createWriteStream, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { runInNewContext } from "node:vm";
import { logWarning } from "@zoonk/utils/logger";
import { Client, DatabaseError, Pool, defaults, types } from "pg";

const CONNECTION_TIMEOUT_MS = 10_000;
const MAX_CONNECTIONS = 10;

/**
 * `attachDatabasePool` keeps a function billed while pg's idle timer runs. Two seconds spans
 * the common 1.7s gap between lesson requests without waiting through a six-second poll.
 */
const HOLDS_MS = [2000, 1000, 500, 250];
const HOLD_BLOCK_MS = 45_000;

/** Next refuses its own `Date.now` in a prerender, and `performance` stops while an instance sleeps. */
const wallClock = runInNewContext("Date.now") as () => number;

/** Every instance reads the same clock, so all of them change value together. */
const currentHold = () => HOLDS_MS[Math.floor(wallClock() / HOLD_BLOCK_MS) % HOLDS_MS.length] ?? 2000;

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
  override connect(...args: unknown[]): never {
    const started = performance.now();
    const hold = currentHold();
    const report = () =>
      // oxlint-disable-next-line eslint/no-console -- Read back from the preview's logs.
      console.log(JSON.stringify({ connectMs: performance.now() - started, hold, probe: "connect" }));
    this.once("connect", report);
    // oxlint-disable-next-line typescript/unbound-method -- `Reflect.apply` passes `this`.
    return Reflect.apply(super.connect as Run, this, args) as never;
  }

  override query(...args: unknown[]): never {
    // oxlint-disable-next-line typescript/unbound-method -- `Reflect.apply` passes `this`.
    const run: Run = (...query) => Reflect.apply(super.query, this, query);
    const callback = args.at(-1);

    // The pool's own `query()` hands the client a callback; transactions await.
    const sent =
      typeof callback === "function"
        ? run(...args.slice(0, -1), (error: unknown, value: unknown) => {
            dropQuotedValues(error);
            Reflect.apply(callback, undefined, [error, value]);
          })
        : run(...args);

    const result =
      sent instanceof Promise
        ? sent.catch((error: unknown) => {
            dropQuotedValues(error);
            throw error;
          })
        : sent;

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What the driver returns, for each of its overloads.
    return result as never;
  }
}

export function createDatabasePool(connectionString: string | undefined) {
  const building = process.env.NEXT_PHASE === "phase-production-build";
  /** Fluid reuses concurrent connections; bound both socket setup and waiting for a free client. */
  const pool = new Pool({
    Client: PrivateClient,
    connectionString,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: HOLDS_MS[0],
    max: building ? BUILD_MAX_CONNECTIONS : MAX_CONNECTIONS,
    types: rawTypes,
  });

  Object.defineProperty((pool as unknown as { options: object }).options, "idleTimeoutMillis", {
    configurable: true,
    enumerable: true,
    get: currentHold,
  });

  // A connection the server dropped while idle. pg has already let go of it, and without a listener the
  // error would end the process.
  pool.on("error", (error) => {
    logWarning("An idle database connection was dropped", error);
  });

  if (process.env.ZOONK_QUERY_LOG && !building) {
    logQueries(pool, process.env.ZOONK_QUERY_LOG);
  }

  (globalThis as { poolProbe?: unknown }).poolProbe = {
    fresh: async () => {
      const client = new PrivateClient({ connectionString });
      const at = performance.now();
      await client.connect();
      const connected = performance.now();
      await client.query("select 1");
      const first = performance.now();
      await client.query("select 1");
      const second = performance.now();
      await client.end();
      return { connect: connected - at, first: first - connected, warm: second - first };
    },
  };

  return pool;
}
