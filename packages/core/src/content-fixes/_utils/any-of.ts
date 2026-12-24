import { type Filter, or } from "@zoonk/db";

type FixedModel = "ContentFix" | "LessonSentence" | "Step";

/** Rows that match at least one of the filters, so none match an empty list. */
export function anyOf<Name extends FixedModel>(filters: readonly Filter<Name>[]): Filter<Name> {
  return (row, tools) => or(...filters.map((matches) => matches(row, tools)));
}
