import { type RequirementFacts, decideConditions } from "../../../requirements/applies-to";
import { type LawCard } from "../../../requirements/requirement-contract";

/** What isn't known yet stays on the list. */
export function listAsks<Card extends LawCard>(
  card: Card,
  facts: RequirementFacts,
): Card["asks"][number][] {
  return card.asks.filter((ask) => !ask.for || decideConditions([ask.for], facts).reaches !== "no");
}
