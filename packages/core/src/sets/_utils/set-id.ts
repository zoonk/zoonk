import { type GoalSet } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";

/**
 * A set's id, worked out from what makes it one set of its goal (its kind and number), so a set has
 * it before it opens. A request read before the set opened names the same set as one read after,
 * and a request sent again after its set finished names that set, never the one that came next.
 */
export function getGoalSetId({
  goalId,
  kind,
  number,
}: Pick<GoalSet, "goalId" | "kind" | "number">): string {
  return getHashedUuid(`goalSet:${goalId}:${kind}:${number}`);
}
