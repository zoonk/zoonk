import { AsyncLocalStorage } from "node:async_hooks";
import { prisma } from "@zoonk/db";
import { afterAll, afterEach } from "vitest";

type OpenTransaction = { open: boolean };

const transactions = new AsyncLocalStorage<OpenTransaction | null>();
const secondConnections: Error[] = [];

const RAW_QUERIES = ["$executeRaw", "$executeRawUnsafe", "$queryRaw", "$queryRawUnsafe"] as const;

/** Reported when the test ends, since the code under test may catch what its query throws. */
function report(query: string) {
  if (transactions.getStore()?.open) {
    secondConnections.push(
      new Error(
        `prisma.${query} ran inside an open transaction, so it waits for a second connection while holding one: under load that times the transaction out (P2028), and it can't see the transaction's own writes. Use the transaction's client, or read before the transaction opens. A test that races another request against the transaction wraps that request in asAnotherRequest.`,
      ),
    );
  }
}

function isModel(key: string): boolean {
  const value: unknown = Reflect.get(prisma, key);
  return !/^[$_]/u.test(key) && typeof value === "object" && value !== null && "findMany" in value;
}

function watchModels() {
  const models = Object.getOwnPropertyNames(prisma).filter((key) => isModel(key));

  if (models.length === 0) {
    throw new TypeError("Prisma's client lists no models to watch");
  }

  for (const key of models) {
    const model: unknown = Reflect.get(prisma, key);

    Object.defineProperty(prisma, key, {
      configurable: true,
      get() {
        report(key);
        return model;
      },
    });
  }
}

/** A transaction's client inherits these from `prisma`, so only calls on `prisma` itself count. */
function watchRawQueries() {
  for (const key of RAW_QUERIES) {
    const run: unknown = Reflect.get(prisma, key);

    if (typeof run !== "function") {
      throw new TypeError(`Prisma's client has no ${key} to watch`);
    }

    Reflect.set(prisma, key, function watched(this: unknown, ...args: unknown[]): unknown {
      if (this === prisma) {
        report(key);
      }

      const result: unknown = Reflect.apply(run, this, args);
      return result;
    });
  }
}

function watchTransactions() {
  const transact: unknown = Reflect.get(prisma, "$transaction");

  if (typeof transact !== "function") {
    throw new TypeError("Prisma's client has no $transaction to watch");
  }

  Reflect.set(prisma, "$transaction", function watched(this: unknown, ...args: unknown[]): unknown {
    report("$transaction");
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

watchModels();
watchRawQueries();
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
