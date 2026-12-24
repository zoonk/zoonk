import { type RequirementFacts, pickClause } from "../../requirements/applies-to";
import { type LawCard } from "../../requirements/requirement-contract";

export type LawDates = {
  /** So many days after somebody's first day, or null when the law names none. 0 is before they start. */
  dueInDays: number | null;
  /** Every so many months, or null when it's once or the company decides. */
  everyMonths: number | null;
  /** The law wants it again and leaves how often to the company, which has to say. */
  isCompanysChoice: boolean;
};

/** The dates a law sets for a company like this one, which is what giving its course starts from. */
export function getLawDates(card: LawCard, facts: RequirementFacts): LawDates {
  const months = pickClause(card.when.again, facts)?.months ?? null;

  return {
    dueInDays: pickClause(card.when.first, facts)?.days ?? null,
    everyMonths: months === "companySets" ? null : months,
    isCompanysChoice: months === "companySets",
  };
}
