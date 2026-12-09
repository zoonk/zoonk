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

/**
 * Whether a request names the goal's current set: by its id, or by null while no set is open, the
 * way a set not opened yet was named before its id was known. Compare it with facts read under the
 * learner's lock.
 */
export function namesCurrentSet({
  openedBefore,
  setId,
  set,
}: {
  /** The goal had this set open before the request's write. */
  openedBefore: boolean;
  set: Pick<GoalSet, "id">;
  setId: string | null;
}): boolean {
  return setId === null ? !openedBefore : setId === set.id;
}
