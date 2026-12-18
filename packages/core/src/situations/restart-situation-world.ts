import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { changeWorld } from "./_utils/situation-world-rows";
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

  const world = { goalId: owned.goal.id, userId: owned.userId, worldId };

  return changeWorld<RestartSituationWorldResult>(world, (stored) => {
    if (!stored) {
      return { result: { status: "notFound" } };
    }

    const next = { ...stored, decisions: [], dropped: [], pending: [], values: [] };
    return { result: { status: "restarted", world: next }, world: next };
  });
}
