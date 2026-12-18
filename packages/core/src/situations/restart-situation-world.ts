import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { findWorld, storeWorld } from "./_utils/situation-world-rows";
import { type SituationWorld } from "./contract";

export type RestartSituationWorldResult =
  | { status: "restarted"; world: SituationWorld }
  | { status: "notFound" | "unauthorized" };

/** The learner's rules stay: they are theirs, not the world's. */
export async function restartSituationWorld({
  goalId,
  worldId,
}: {
  goalId: string;
  worldId: string;
}): Promise<RestartSituationWorldResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const stored = await findWorld({ goalId: owned.goal.id, worldId });

  if (!stored) {
    return { status: "notFound" };
  }

  const world = { ...stored, decisions: [], dropped: [], pending: [], values: [] };
  await storeWorld({ goalId: owned.goal.id, userId: owned.userId, world });

  return { status: "restarted", world };
}
