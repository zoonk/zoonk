import "server-only";
import { prisma } from "@zoonk/db";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { toSituationWorld } from "./_utils/situation-world-rows";
import { type SituationWorld } from "./contract";

export type ListSituationWorldsResult =
  | { status: "ready"; worlds: SituationWorld[] }
  | { status: "notFound" | "unauthorized" };

/** The learner's worlds in this goal, the most recently played first. */
export async function listSituationWorlds({
  goalId,
}: {
  goalId: string;
}): Promise<ListSituationWorldsResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const rows = await prisma.situationWorld.findMany({
    orderBy: { updatedAt: "desc" },
    where: { goalId: owned.goal.id, userId: owned.userId },
  });

  return { status: "ready", worlds: rows.map((row) => toSituationWorld(row)) };
}
