import { DrizzleQueryError } from "drizzle-orm";
import { type NodePgDatabase } from "drizzle-orm/node-postgres";
import { getErrorCode } from "./error-code";
import { type relations } from "./tables/relations";

const DEFAULT_LIMIT_MS = 5000;

type Relations = typeof relations;
type IsolationLevel = "read committed" | "repeatable read" | "serializable";
type Options = { isolationLevel?: IsolationLevel; timeoutMs?: number };

/**
 * What runs queries: `db`, or the client a transaction hands out. Both have this one named type, so a
 * function takes either, and TypeScript compares a name instead of 168 tables each time one is passed.
 */
// oxlint-disable-next-line typescript/consistent-type-definitions -- Only an interface is compared by name.
export interface Database extends Omit<NodePgDatabase<Relations>, "transaction"> {
  transaction: <Result>(
    run: (tx: Database) => Promise<Result>,
    options?: Options,
  ) => Promise<Result>;
}

/** A transaction that ran past its time limit. PostgreSQL ended it, so it wrote nothing. */
export class TransactionTimeoutError extends Error {
  override name = "TransactionTimeoutError";
}

const TIMED_OUT = "25P04";
const ENDS = new Set(["commit", "rollback"]);

type Run = (query: { text: string }, params?: unknown[]) => Promise<unknown>;

/**
 * A transaction's connection runs its queries in turn, and none once the transaction has ended: when one of
 * several side by side fails, what the others still send would be saved outside it. `end` closes it.
 */
function takeTurns(session: object): { end: () => void } {
  const client: unknown = Reflect.get(session, "client");

  if (typeof client !== "object" || client === null || !("query" in client)) {
    throw new TypeError("A transaction has no client to take turns on");
  }

  let isOpen = true;
  let last: Promise<unknown> = Promise.resolve();

  const query: Run = (statement, ...params) => {
    if (!isOpen && !ENDS.has(statement.text)) {
      return Promise.reject(new Error("The transaction this query belongs to has ended"));
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The driver's own query, as Drizzle calls it.
    const run = (): Promise<unknown> => (client as { query: Run }).query(statement, ...params);
    const result = last.then(run, run);
    last = result;
    return result;
  };

  Reflect.set(session, "client", { query });

  return {
    end: () => {
      isOpen = false;
    },
  };
}

/**
 * PostgreSQL says so to a statement that was running. One that was idle finds its connection gone,
 * with no code from the database.
 */
function isTimeout(error: unknown, isPastLimit: boolean): boolean {
  const code = getErrorCode(error);
  return code === TIMED_OUT || (isPastLimit && error instanceof DrizzleQueryError && !code);
}

/**
 * A transaction holds a connection and its locks, so each has a time limit PostgreSQL enforces. It
 * travels with `BEGIN`, which Drizzle builds from the isolation level as written, to save a trip.
 */
export function withTimeLimit(database: NodePgDatabase<Relations>): Database {
  const begin = database.transaction.bind(database);

  async function transaction<Result>(
    run: (tx: Database) => Promise<Result>,
    { isolationLevel = "read committed", timeoutMs = DEFAULT_LIMIT_MS }: Options = {},
  ): Promise<Result> {
    let startedAt = Number.POSITIVE_INFINITY;

    try {
      return await begin(
        async (tx) => {
          startedAt = performance.now();
          const turns = takeTurns(tx._.session);

          try {
            const result = await run(tx);
            // A commit whose answer is lost may have been made, so only PostgreSQL can say it timed out.
            startedAt = Number.POSITIVE_INFINITY;
            return result;
          } finally {
            turns.end();
          }
        },
        {
          isolationLevel:
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above: the limit rides along.
            `${isolationLevel}; set local transaction_timeout = ${Math.trunc(timeoutMs)}` as IsolationLevel,
        },
      );
    } catch (error) {
      if (isTimeout(error, performance.now() - startedAt >= timeoutMs)) {
        throw new TransactionTimeoutError(`The transaction ran past its ${timeoutMs} ms`, {
          cause: error,
        });
      }

      throw error;
    }
  }

  return Object.assign(database, { transaction });
}
