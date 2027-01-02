/** What a mark means for a student who wasn't there. */
export const AWAY_MEANINGS = ["excused", "unexcused"] as const;

export function isAway(meaning: string | undefined): boolean {
  return AWAY_MEANINGS.some((away) => away === meaning);
}
