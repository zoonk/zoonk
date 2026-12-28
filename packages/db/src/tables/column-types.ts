import { customType, pgEnum } from "drizzle-orm/pg-core";

/** `drizzle.config.ts` sets it: the migration tool reads this schema to write SQL, not to query. */
const isWritingMigration = Boolean(process.env.ZOONK_WRITING_MIGRATION);

/**
 * The app's clock, which every new row's time comes from, as UTC. PostgreSQL's own `now()` follows the
 * connection's time zone, and these columns hold none.
 */
export function appNow(): Date {
  return new Date();
}

/**
 * An enum whose values the database spells another way (`worked_example` for our `workedExample`).
 * `renamed` lists only those; the rest are the same in both. `databaseOrder` is for an enum whose
 * values the database holds in another order than ours. The migration tool gets the database's own
 * enum, the only kind it writes correctly.
 */
export function namedEnum<Name extends string>(
  enumName: string,
  values: Readonly<Record<Name, Name>>,
  renamed: Partial<Record<Name, string>>,
  databaseOrder: readonly Name[] = Object.values<Name>(values),
) {
  const names = new Map(
    Object.entries<string | undefined>(renamed).map(([name, value]) => [value, name]),
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The column holds no value its enum lacks.
  const toName = (value: string) => (names.get(value) ?? value) as Name;

  const column = customType<{ data: Name; driverData: string; jsonData: string }>({
    dataType: () => `"${enumName}"`,
    fromDriver: toName,
    fromJson: toName,
    toDriver: (name) => renamed[name] ?? name,
  });

  const storedValues = Object.fromEntries(
    databaseOrder.map((name) => [name, renamed[name] ?? name]),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Both make a column from its name.
  return isWritingMigration ? (pgEnum(enumName, storedValues) as unknown as typeof column) : column;
}

/**
 * Columns no code uses anymore, which the release still running reads until the next one is live. The
 * migration tool sees them, so it doesn't drop them; queries never name them.
 * @public
 */
export function unused<Columns extends object>(columns: Columns): object {
  return isWritingMigration ? columns : {};
}
