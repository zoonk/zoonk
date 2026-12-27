import { columnsByName } from "@zoonk/core/library/activities/programs/columns-by-name";
import { isSameList } from "@zoonk/utils/same-list";
import { type QueryResult } from "../_sandbox/run-query";

export function compareRows({ actual, expected }: { actual: QueryResult; expected: QueryResult }) {
  const [result, target] = [columnsByName(actual), columnsByName(expected)];

  if (!isSameList(result.columns, target.columns)) {
    return null;
  }

  const remaining = new Map<string, number[]>();

  for (const [index, row] of target.rows.entries()) {
    const key = JSON.stringify(row);
    const indexes = remaining.get(key) ?? [];
    indexes.push(index);
    remaining.set(key, indexes);
  }

  const expectedFound = target.rows.map(() => false);

  const actualMatched = result.rows.map((row) => {
    const index = remaining.get(JSON.stringify(row))?.shift();

    if (index === undefined) {
      return false;
    }

    expectedFound[index] = true;
    return true;
  });

  return { actualMatched, expectedFound };
}
