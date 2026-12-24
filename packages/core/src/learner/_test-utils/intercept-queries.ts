import { createRequire } from "node:module";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";

type Driver = { query: (...args: unknown[]) => unknown };
type SentQuery = { connection: object; run: () => unknown; text: string };

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The driver `@zoonk/db` uses, without adding a second pg dependency.
const { Client } = createRequire(import.meta.resolve("@zoonk/db"))("pg") as {
  Client: { prototype: Driver };
};

function toText(query: unknown): string {
  return typeof query === "object" && query !== null && "text" in query
    ? String(query.text)
    : String(query);
}

/** Every query sent to PostgreSQL, before it runs; `intercept` decides when to run it. Returns the undo. */
export function interceptQueries(intercept: (query: SentQuery) => unknown): () => void {
  const original = Client.prototype.query;

  Client.prototype.query = function query(this: object, ...args: unknown[]) {
    return intercept({
      connection: this,
      run: () => Reflect.apply(original, this, args),
      text: toText(args[0]),
    });
  };

  return () => {
    Client.prototype.query = original;
  };
}

/** Another request makes `change` right after the first read of the next repeatable-read transaction, whose other reads wait for it. */
export function changeDuringSnapshot(change: () => Promise<unknown>): () => void {
  const changed = Promise.withResolvers<null>();
  const snapshot: { connection: object | null; reads: number } = { connection: null, reads: 0 };

  return interceptQueries(({ connection, run, text }) => {
    if (!snapshot.connection && /REPEATABLE READ/u.test(text)) {
      snapshot.connection = connection;
      return run();
    }

    if (connection !== snapshot.connection) {
      return run();
    }

    snapshot.reads += 1;

    if (snapshot.reads > 1) {
      return changed.promise.then(run);
    }

    return Promise.resolve(run()).then(async (rows) => {
      await asAnotherRequest(change).finally(() => changed.resolve(null));
      return rows;
    });
  });
}
