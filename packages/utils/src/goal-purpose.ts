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
