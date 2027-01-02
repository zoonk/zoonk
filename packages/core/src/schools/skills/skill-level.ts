/** Where a student stands on a skill. Nobody types one: it's always these answers, read again. */
export const SKILL_LEVELS = ["needsHand", "gettingThere", "knows"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

/** How many of their last answers say it. */
export const LAST_ANSWERS = 4;
const FEWEST_ANSWERS = 2;

/**
 * The one rule, for every page, count and file: of the last four first tries, three right is known, three wrong needs
 * a hand and two of each is getting there. With two or three so far, all of them have to agree. One says nothing yet.
 */
export function findSkillLevel(isRight: readonly boolean[]): SkillLevel | null {
  const last = isRight.slice(0, LAST_ANSWERS);
  const right = last.filter(Boolean).length;
  const slips = last.length === LAST_ANSWERS ? 1 : 0;

  if (last.length < FEWEST_ANSWERS) {
    return null;
  }

  if (last.length - right <= slips) {
    return "knows";
  }

  return right <= slips ? "needsHand" : "gettingThere";
}
