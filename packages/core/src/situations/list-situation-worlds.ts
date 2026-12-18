import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { toSituationWorld } from "./_utils/situation-world-rows";
import { type SituationWorld } from "./contract";

export type ListSituationWorldsResult =
  | { status: "ready"; worlds: SituationWorld[] }
  | { status: "notFound" | "unauthorized" };

export async function listSituationWorlds({
  goalId,
}: {
  goalId: string;
}): Promise<ListSituationWorldsResult> {
  "use cache: private";

  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  cacheTag(getGoalsCacheTag(owned.userId));

  const rows = await prisma.situationWorld.findMany({
    orderBy: { updatedAt: "desc" },
    where: { goalId: owned.goal.id, userId: owned.userId },
  });

  return { status: "ready", worlds: rows.map((row) => toSituationWorld(row)) };
}
