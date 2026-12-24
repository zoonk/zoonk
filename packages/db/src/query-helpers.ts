import { type AggregateSelector } from "@prisma/orm-postgres/orm-client";

export { all, and, not, or } from "@prisma/orm-postgres/orm-client";

/** Thrown when an update or a delete that names one row finds none. */
class RowNotFoundError extends Error {
  override name = "RowNotFoundError";
}

/**
 * The one row a write changed, or null. Give it `updateAll` or `deleteAll`, whose filter names one row:
 * they check the whole filter as they write. Prisma's `updateFirst` and `deleteFirst` look the row up
 * first and then write by its key, so of two requests claiming one row, both can win.
 */
export async function foundOrNull<Row>(write: PromiseLike<readonly Row[]>): Promise<Row | null> {
  const [row] = await write;
  return row ?? null;
}

/** The one row a write changed. Throws when none matched, which a caller could miss. */
export async function found<Row>(write: PromiseLike<readonly Row[]>): Promise<Row> {
  const row = await foundOrNull(write);

  if (row === null) {
    throw new RowNotFoundError("The row to change doesn't exist");
  }

  return row;
}

type CountSpec = { count: AggregateSelector<number> };

type Countable = {
  aggregate: (
    build: (aggregate: { count: () => AggregateSelector<number> }) => CountSpec,
  ) => PromiseLike<unknown>;
};

export async function countRows(rows: Countable): Promise<number> {
  const result = await rows.aggregate((aggregate) => ({ count: aggregate.count() }));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The spec above asks for this one number; Prisma's own result type needs each model's.
  return (result as { count: number }).count;
}

const escapeLike = (text: string) => text.replaceAll(/[\\%_]/gu, String.raw`\$&`);

/** Patterns for `like` and `ilike` that match the text itself, wildcards included. */
export const likePattern = {
  contains: (text: string) => `%${escapeLike(text)}%`,
  endsWith: (text: string) => `%${escapeLike(text)}`,
  equals: escapeLike,
  startsWith: (text: string) => `${escapeLike(text)}%`,
};

/** A row its foreign key requires. Prisma types a relation as maybe missing once `include` shapes it, since a filter there could leave it out. */
export function related<Row>(row: Row | null): Row {
  if (row === null) {
    throw new RowNotFoundError("A required relation is missing");
  }

  return row;
}

/** A list column's items. PostgreSQL allows NULL for a list and inside it: an absent list reads as empty. */
export function listOf<Item>(list: readonly (Item | null)[] | null): Item[] {
  return (list ?? []).filter((item) => item !== null);
}
