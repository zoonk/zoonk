/** What one more goal needs: how many goals to pause before it fits in the `limit` studied at once. */
export type GoalRoom = { limit: number; pauses: number };

/** A guest's goals join an account's on sign-in, so a learner can study more goals than the limit. */
export function getGoalRoom({ active, limit }: { active: number; limit: number }): GoalRoom {
  return { limit, pauses: Math.max(1, active - limit + 1) };
}
