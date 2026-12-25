import { AsyncLocalStorage } from "node:async_hooks";
import { type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { Client, type Pool, type QueryConfig } from "pg";

type Opening = {
  isReadOnly: boolean;
  /** Set once its transaction began with them. Until then, whoever opened it still has to send them. */
  isSent: boolean;
  /** What the transaction needs before anything else runs in it. */
  settings: QueryConfig;
};

/** Writes a statement as Drizzle itself sends it. */
const dialect = new PgDialect();

const openings = new AsyncLocalStorage<Opening>();

/**
 * Sends the next transaction's `BEGIN` and its settings in one trip, and doesn't wait for the `COMMIT` of one
 * that only read. A page opens a dozen of these, and most of their time was those trips.
 */
export function openTogether<T>(
  { isReadOnly, settings }: { isReadOnly: boolean; settings: SQL },
  run: (opening: Readonly<Pick<Opening, "isSent">>) => Promise<T>,
): Promise<T> {
  const { params, sql: text } = dialect.sqlToQuery(settings);
  const opening = { isReadOnly, isSent: false, settings: { text, values: params } };
  return openings.run(opening, () => run(opening));
}

type Run = (...args: unknown[]) => Promise<unknown>;

/** Drizzle sends its options and our time limit with a `begin`, and a `commit` alone. */
function says(query: unknown, word: "begin" | "commit"): boolean {
  return Boolean(
    query &&
    typeof query === "object" &&
    "text" in query &&
    typeof query.text === "string" &&
    query.text.startsWith(word),
  );
}

/** The pool must pipeline its queries, so what's sent first runs first and nobody waits in between. */
export function addOpenTogether(pool: Pool): void {
  pool.on("connect", (client) => {
    const logged: unknown = Object.getOwnPropertyDescriptor(client, "query")?.value;

    // Looked up each time, as pg does: a test that watches statements does it on connections already open.
    const send: Run = (...args) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The driver's own query, awaited here.
      const run = (logged ?? Reflect.get(Client.prototype, "query")) as Run;
      return Reflect.apply(run, client, args);
    };

    let isReading = false;

    const query: Run = async (...args) => {
      const [asked] = args;

      if (says(asked, "begin")) {
        const opening = openings.getStore();
        const isNamed = opening !== undefined && !opening.isSent;
        isReading = isNamed && opening.isReadOnly;

        if (isNamed) {
          opening.isSent = true;
          const [begun] = await Promise.all([send(...args), send(opening.settings)]);
          return begun;
        }
      }

      if (isReading && says(asked, "commit")) {
        // Its rows are here already, and the connection's next query waits its turn behind this one.
        // oxlint-disable-next-line zoonk/no-silent-catch -- Nothing was written, and a lost connection fails its next query.
        send(...args).catch(() => null);
        return { command: "COMMIT", fields: [], rowCount: null, rows: [] };
      }

      return send(...args);
    };

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above.
    client.query = ((...args: unknown[]) =>
      typeof args.at(-1) === "function" ? send(...args) : query(...args)) as typeof client.query;
  });
}
