import { type RequirementFacts, mayHoldFor } from "../../../requirements/applies-to";
import { type LawCard } from "../../../requirements/requirement-contract";

/** What isn't known yet stays on the list, a line for one city included while the company didn't say its own. */
export function listAsks<Card extends LawCard>(
  card: Card,
  facts: RequirementFacts,
): Card["asks"][number][] {
  return card.asks.filter((ask) => mayHoldFor(ask.for, facts));
}
