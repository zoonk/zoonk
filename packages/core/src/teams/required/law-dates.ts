import { type RequirementFacts, pickClause } from "../../requirements/applies-to";
import { type LawCard } from "../../requirements/requirement-contract";

export type LawDates = {
  dueInDays: number | null;
  everyMonths: number | null;
  isCompanysChoice: boolean;
};

export function getLawDates(card: LawCard, facts: RequirementFacts): LawDates {
  const months = pickClause(card.when.again, facts)?.months ?? null;

  return {
    dueInDays: pickClause(card.when.first, facts)?.days ?? null,
    everyMonths: months === "companySets" ? null : months,
    isCompanysChoice: months === "companySets",
  };
}
