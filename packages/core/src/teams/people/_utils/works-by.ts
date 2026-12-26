import { type Filter } from "@zoonk/db";
import { WORKS_THERE } from "./find-by-name";

/** Whoever works there on that day, also while the company's plan is all that keeps them out of its pages. */
export function worksBy(day: Date) {
  return {
    ...WORKS_THERE,
    OR: [
      { firstDay: { isNull: true } },
      { firstDay: { lte: day } },
      { stays: { toDay: { isNull: true } } },
    ],
  } satisfies Filter<"teamsPeople">;
}
