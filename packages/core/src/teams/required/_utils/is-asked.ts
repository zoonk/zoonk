import { isAskedOf } from "../../../requirements/company-laws";
import { findLawCard } from "../../../requirements/requirements";
import { type PlacedCompany, toRequirementFacts } from "../law-facts";

/**
 * Whether the law of a course asks a company like this one for it, by what the company said of itself. While we
 * don't know, it's the company's to decide.
 */
export function isAsked(company: PlacedCompany, { cardId }: { cardId: string | null }): boolean {
  const card = cardId ? findLawCard(cardId) : null;
  return card !== null && isAskedOf(card, toRequirementFacts(company));
}
