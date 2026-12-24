import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";

/** The lessons that teach a line, counted from 1. */
export function listLessons(card: LawCard, { id }: LawCard["asks"][number]): number[] {
  return hasLessons(card)
    ? card.lessons.flatMap(({ covers }, index) => (covers.includes(id) ? [index + 1] : []))
    : [];
}
