import { type RequirementFacts, mayHoldFor } from "../../../requirements/applies-to";
import { listGroups } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";

/**
 * What isn't known yet stays on the list, a line for one city included while the company didn't say its own.
 * A line about people it has none of goes.
 */
export function listAsks<Card extends LawCard>(
  card: Card,
  facts: RequirementFacts,
): Card["asks"][number][] {
  const here = listGroups(card, facts).map(({ id }) => id);

  const hasNobodyOf = (ids: readonly string[]) =>
    here.length > 0 && !ids.some((id) => here.includes(id));

  return card.asks.filter(
    (ask) => mayHoldFor(ask.for, facts) && !hasNobodyOf(ask.for?.groups ?? here),
  );
}
