import { type Column, type Tab } from "./write-workbook";

type Shown = number | string | null;

async function* toValues<Row>(
  rows: AsyncIterable<readonly Row[]> | readonly Row[],
  columns: readonly { value: (row: Row) => Shown }[],
): AsyncGenerator<Shown[][]> {
  const toRows = (some: readonly Row[]) =>
    some.map((row) => columns.map(({ value }) => value(row)));

  if (Symbol.asyncIterator in rows) {
    for await (const some of rows) {
      yield toRows(some);
    }
  } else {
    yield toRows(rows);
  }
}

/** A tab from what it lists: each column has its words and the part of a row it shows. */
export function makeTab<Row>({
  columns,
  rows,
  ...tab
}: Pick<Tab, "about" | "name"> & {
  columns: readonly (Column & { value: (row: NoInfer<Row>) => Shown })[];
  /** All at once, or a few at a time. */
  rows: AsyncIterable<readonly Row[]> | readonly Row[];
}): Tab {
  return { ...tab, columns, rows: toValues(rows, columns) };
}
