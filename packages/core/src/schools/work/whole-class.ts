import { type Filter, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";

const KEY = "isForWholeClass";

/** `Assignment.rules` of what was given to the whole class with its youngest left out, since it's too old for them. */
export const WHOLE_CLASS_RULES = { [KEY]: true };

/** The same, for a query. */
export const givenToWholeClass = {
  OR: [{ enrollmentIds: { eq: [] } }, { RAW: (row) => jsonAt(row.rules, [KEY]).eq(true) }],
} satisfies Filter<"assignments">;

/** Where the class is follows from this, never from what a few got. */
export function isForWholeClass({
  enrollmentIds,
  rules,
}: {
  enrollmentIds: readonly string[];
  rules: unknown;
}): boolean {
  return enrollmentIds.length === 0 || (isJsonObject(rules) && rules[KEY] === true);
}
