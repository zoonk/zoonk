/**
 * What a learn goal is for. The first five set how deep and wide it goes; an occasion (an interview,
 * a competition, teaching others) keeps the goal on what that occasion asks.
 */
export const GOAL_PURPOSES = [
  "overview",
  "deep",
  "work",
  "careerChange",
  "refresh",
  "interview",
  "competition",
  "teaching",
] as const;

export type GoalPurpose = (typeof GOAL_PURPOSES)[number];

export function readGoalPurpose(value: unknown): GoalPurpose | undefined {
  return GOAL_PURPOSES.find((purpose) => purpose === value);
}

const OCCASION_PURPOSES: ReadonlySet<GoalPurpose> = new Set([
  "competition",
  "interview",
  "teaching",
]);

/** An occasion bounds a goal to what it asks, so its path stays whole and on that occasion. */
export function isOccasionPurpose(value: unknown): boolean {
  const purpose = readGoalPurpose(value);
  return purpose !== undefined && OCCASION_PURPOSES.has(purpose);
}
