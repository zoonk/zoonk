import { AsyncLocalStorage } from "node:async_hooks";
import { db } from "@zoonk/db";
import { afterAll, afterEach } from "vitest";

type OpenTransaction = { open: boolean };

const transactions = new AsyncLocalStorage<OpenTransaction | null>();
const secondConnections: Error[] = [];

const QUERIES = [
  "delete",
  "execute",
  "insert",
  "query",
  "select",
  "selectDistinct",
  "selectDistinctOn",
  "update",
  "with",
] as const;

/** Reported when the test ends, since the code under test may catch what its query throws. */
function report(query: string) {
  if (transactions.getStore()?.open) {
    secondConnections.push(
      new Error(
        `db.${query} ran inside an open transaction, so it waits for a second connection while holding one: under load that times the transaction out, and it can't see the transaction's own writes. Use the transaction's client, or read before the transaction opens. A test that races another request against the transaction wraps that request in asAnotherRequest.`,
      ),
    );
  }
}

/** A transaction hands out its own client, so only reads of `db`'s own members count. */
function watchQueries() {
  for (const key of QUERIES) {
    const member: unknown = Reflect.get(db, key);

    if (member === undefined) {
      throw new TypeError(`The database client has no ${key} to watch`);
    }

    Object.defineProperty(db, key, {
      configurable: true,
      get() {
        report(key);
        return member;
      },
    });
  }
}

/** A count inside another query is part of its SQL: only one that's awaited runs. */
function watchCounts() {
  const count: unknown = Reflect.get(db, "$count");

  if (typeof count !== "function") {
    throw new TypeError("The database client has no $count to watch");
  }

  Reflect.set(db, "$count", function watched(this: unknown, ...args: unknown[]): unknown {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Drizzle's count is a thenable piece of SQL.
    const counting = Reflect.apply(count, this, args) as PromiseLike<number>;
    const run = counting.then.bind(counting);

    return Object.assign(counting, {
      // oxlint-disable-next-line unicorn/no-thenable -- The count is one already; this reports when it runs.
      then: (...handlers: Parameters<typeof run>) => {
        report("$count");
        return run(...handlers);
      },
    });
  });
}

function watchTransactions() {
  const transact: unknown = Reflect.get(db, "transaction");

  if (typeof transact !== "function") {
    throw new TypeError("The database client has no transaction to watch");
  }

  Reflect.set(db, "transaction", function watched(this: unknown, ...args: unknown[]): unknown {
    report("transaction");
    const [run, ...options] = args;

    const scoped =
      typeof run === "function" &&
      ((client: unknown) => {
        const transaction = { open: true };

        return transactions.run(transaction, async () => {
          try {
            const result: unknown = await Reflect.apply(run, undefined, [client]);
            return result;
          } finally {
            transaction.open = false;
          }
        });
      });

    const result: unknown = Reflect.apply(transact, this, [scoped || run, ...options]);

    return result;
  });
}

watchQueries();
watchCounts();
watchTransactions();

function throwFirst() {
  const [first] = secondConnections.splice(0);

  if (first) {
    throw first;
  }
}

/**
 * Fails a test, or a file's own cleanup, whose code queries through the shared client while it holds
 * a transaction open.
 */
export function allowOneConnectionPerTransaction(): void {
  afterEach(throwFirst);

  // Files share workers, so a file's cleanup must not fail the next file's first test.
  afterAll(throwFirst);
}

/** Runs `request` as another request would, for a test that races one against an open transaction. */
export function asAnotherRequest<T>(request: () => Promise<T>): Promise<T> {
  return transactions.run(null, async () => {
    const result = await request();
    return result;
  });
}
