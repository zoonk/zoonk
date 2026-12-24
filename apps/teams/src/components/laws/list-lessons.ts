import { findLawCourse } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";

/** The lessons that teach a line, counted from 1. */
export function listLessons(card: LawCard, { id }: LawCard["asks"][number]): number[] {
  return (
    findLawCourse(card)?.lessons.flatMap(({ covers }, index) =>
      covers.includes(id) ? [index + 1] : [],
    ) ?? []
  );
}
