import { AsyncLocalStorage } from "node:async_hooks";
import { type Pool, type QueryConfig } from "pg";

type Opening = {
  isReadOnly: boolean;
  /** Set once its transaction began with them. Until then, whoever opened it still has to send them. */
  isSent: boolean;
  /** What the transaction needs before anything else runs in it. */
  settings: QueryConfig;
};

const openings = new AsyncLocalStorage<Opening>();

/**
 * Sends the next transaction's `BEGIN` and its settings in one trip, and doesn't wait for the `COMMIT` of one
 * that only read. A page opens a dozen of these, and most of their time was those trips.
 */
export function openTogether<T>(
  { isReadOnly, settings }: Pick<Opening, "isReadOnly" | "settings">,
  run: (opening: Readonly<Opening>) => Promise<T>,
): Promise<T> {
  const opening = { isReadOnly, isSent: false, settings };
  return openings.run(opening, () => run(opening));
}

type Run = (...args: unknown[]) => Promise<unknown>;

function isText(query: unknown, text: string): boolean {
  return Boolean(query && typeof query === "object" && "text" in query && query.text === text);
}

/** The pool must pipeline its queries, so what's sent first runs first and nobody waits in between. */
export function addOpenTogether(pool: Pool): void {
  pool.on("connect", (client) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- pg's overloads, passed on as they came.
    const send = client.query.bind(client) as Run;
    let isReading = false;

    const query: Run = async (...args) => {
      const [asked] = args;

      if (isText(asked, "BEGIN")) {
        const opening = openings.getStore();
        const isNamed = opening !== undefined && !opening.isSent;
        isReading = isNamed && opening.isReadOnly;

        if (isNamed) {
          opening.isSent = true;
          const [begun] = await Promise.all([send(...args), send(opening.settings)]);
          return begun;
        }
      }

      if (isReading && isText(asked, "COMMIT")) {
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
