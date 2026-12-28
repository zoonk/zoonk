/**
 * A query's result with its columns sorted by heading, whatever its case, so two results compare
 * without counting the order the query lists them in. Columns that share a heading keep the order
 * they came in, the only thing that tells them apart.
 */
export function columnsByName<TCell>({
  columns,
  rows,
}: {
  columns: readonly string[];
  rows: readonly (readonly TCell[])[];
}) {
  const sorted = columns
    .map((column, index) => ({ index, name: column.toLowerCase() }))
    .toSorted(
      (first, second) => Number(first.name > second.name) - Number(first.name < second.name),
    );

  return {
    columns: sorted.map(({ name }) => name),
    rows: rows.map((row) => sorted.map(({ index }) => row[index])),
  };
}
