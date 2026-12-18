import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { findWorld, storeWorld } from "./_utils/situation-world-rows";
import { type SituationWorld } from "./contract";

export type RestartSituationWorldResult =
  | { status: "restarted"; world: SituationWorld }
  | { status: "notFound" | "unauthorized" };

/**
 * Starts the world over from its seeded state: carried values, pending records and kept decisions
 * go; the learner's rules stay, since they are theirs. Nothing is ever ruined for good.
 */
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

  const world = { ...stored, decisions: [], pending: [], values: [] };
  await storeWorld({ goalId: owned.goal.id, userId: owned.userId, world });

  return { status: "restarted", world };
}
