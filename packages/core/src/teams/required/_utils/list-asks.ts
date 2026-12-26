import { listGroups } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type LawReader, holdsFor } from "../../../requirements/where";

/**
 * What may be asked there, a line with a condition of its own included, since the company is the one that knows. A
 * line about people the law doesn't name there goes.
 */
export function listAsks<Card extends LawCard>(
  card: Card,
  reader: LawReader,
): Card["asks"][number][] {
  const here = new Set(listGroups(card, reader).map(({ id }) => id));

  return card.asks.filter(
    (ask) =>
      holdsFor(ask, reader) !== "no" && (ask.for?.groups?.some((group) => here.has(group)) ?? true),
  );
}
