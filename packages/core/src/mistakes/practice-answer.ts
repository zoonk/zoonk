import { type Filter, jsonAt, sql } from "@zoonk/db";

/**
 * The lesson or the day block that brought a screen back, in an answer given outside its own
 * lesson.
 */
export const BROUGHT_BACK_BY = "broughtBackBy";

/**
 * Leaves out the notebook's answers and those to a screen brought back, which count for no lesson.
 */
export const ANSWERED_IN_PLACE = {
  RAW: (row) =>
    sql`${jsonAt(row.answer, ["practiceMistakeId"]).isNull()} AND ${jsonAt(row.answer, [BROUGHT_BACK_BY]).isNull()}`,
} satisfies Filter<"attempts">;
