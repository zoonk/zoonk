const MOST_SHOWN = 100;
const SHOWN_SHARE = 0.2;

/**
 * How many characters a capped field has left once the learner is near its limit, or `null` while
 * they're far from it. Length counts UTF-16 units, as `maxLength` does.
 */
export function charactersLeftNearLimit({
  length,
  limit,
}: {
  length: number;
  limit: number;
}): number | null {
  const left = Math.max(limit - length, 0);
  const shownFrom = Math.min(MOST_SHOWN, Math.ceil(limit * SHOWN_SHARE));
  return left <= shownFrom ? left : null;
}
