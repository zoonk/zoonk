import { Client, type ClientConfig } from "pg";

const DATE_STYLE = "DateStyle";

/** What Prisma asks before a connection's first query and again after each of its transactions. */
export function asksForIsoDates(query: unknown): boolean {
  if (typeof query !== "object" || query === null || !("text" in query) || !("values" in query)) {
    return false;
  }

  const { text, values } = query;

  return (
    text === "SELECT set_config($1, $2, false)" &&
    Array.isArray(values) &&
    values.length === 2 &&
    values[0] === DATE_STYLE &&
    values[1] === "ISO"
  );
}

type Status = { parameterName: string; parameterValue: string };
type Query = (...args: unknown[]) => unknown;

/**
 * Prisma asks for ISO dates with a trip to the database that every new connection and every
 * connection back from a transaction pays. PostgreSQL writes them unless told otherwise, and reports
 * its style when a connection opens and whenever it changes, so the answer is already here.
 */
export class IsoDatesClient extends Client {
  constructor(config?: string | ClientConfig) {
    super(config);
    let writesIsoDates = false;

    this.connection.on("parameterStatus", ({ parameterName, parameterValue }: Status) => {
      if (parameterName === DATE_STYLE) {
        writesIsoDates = parameterValue.startsWith("ISO");
      }
    });

    const query: Query = (...args) =>
      writesIsoDates && args.length === 1 && asksForIsoDates(args[0])
        ? Promise.resolve({ rowCount: 1, rows: [] })
        : // oxlint-disable-next-line typescript/unbound-method -- Called on this client, and looked up each time so a test can stand in for it.
          Reflect.apply(super.query, this, args);

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same overloads, one of them answered here.
    this.query = query as typeof this.query;
  }
}
