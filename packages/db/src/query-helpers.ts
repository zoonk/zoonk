/** Thrown when a read or a write that names one row finds none. */
export class RowNotFoundError extends Error {
  override name = "RowNotFoundError";
}

function isList<Item>(value: Item | readonly Item[]): value is readonly Item[] {
  return Array.isArray(value);
}

/** The one row a read or a write must have. Throws when there's none, which a caller could miss. */
export function foundRow<Row>(row: Row | null | undefined | readonly (Row | undefined)[]): Row {
  const first = isList(row) ? row[0] : row;

  if (first === null || first === undefined) {
    throw new RowNotFoundError("The row doesn't exist");
  }

  return first;
}

/** A filter for a column that must hold this value, or hold none when the value is null. */
export function sameAs<Value>(value: Value | null): { eq: Value } | { isNull: true } {
  return value === null ? { isNull: true } : { eq: value };
}
