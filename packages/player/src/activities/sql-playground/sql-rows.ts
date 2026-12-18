import { type QueryResult } from "../_sandbox/run-query";

export function compareRows({ actual, expected }: { actual: QueryResult; expected: QueryResult }) {
  const sameColumns =
    actual.columns.length === expected.columns.length &&
    actual.columns.every(
      (name, index) => name.toLowerCase() === expected.columns[index]?.toLowerCase(),
    );

  if (!sameColumns) {
    return null;
  }

  const remaining = new Map<string, number[]>();

  for (const [index, row] of expected.rows.entries()) {
    const key = JSON.stringify(row);
    const indexes = remaining.get(key) ?? [];
    indexes.push(index);
    remaining.set(key, indexes);
  }

  const expectedFound = expected.rows.map(() => false);

  const actualMatched = actual.rows.map((row) => {
    const index = remaining.get(JSON.stringify(row))?.shift();

    if (index === undefined) {
      return false;
    }

    expectedFound[index] = true;
    return true;
  });

  return { actualMatched, expectedFound };
}
