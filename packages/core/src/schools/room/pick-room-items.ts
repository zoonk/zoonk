import { type PracticeCandidate } from "../../library/items/practice-bank";

/** Enough for a race that goes up and down, and small enough for an old phone to keep. */
const MOST = 16;

/**
 * The skill's own questions first, then what's learned before it. In each, those this class hasn't met come
 * first, and easy ones before hard ones.
 */
export function pickRoomItems({
  askedItemIds,
  candidates,
  skillId,
}: {
  askedItemIds: ReadonlySet<string>;
  candidates: readonly PracticeCandidate[];
  skillId: string;
}): string[] {
  const rank = (item: PracticeCandidate) =>
    Number(askedItemIds.has(item.id)) * 2 + Number(item.skillId !== skillId);

  return candidates
    .toSorted((a, b) => rank(a) - rank(b) || (a.difficulty ?? 0) - (b.difficulty ?? 0))
    .slice(0, MOST)
    .map(({ id }) => id);
}
