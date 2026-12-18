import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { type Exploration, explorationValuesSchema } from "./contract";

export type ListExplorationsResult =
  | { explorations: Exploration[]; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function listExplorations({
  goalId,
  stepIds,
}: {
  goalId: string;
  stepIds: readonly string[];
}): Promise<ListExplorationsResult> {
  "use cache: private";

  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  cacheTag(getGoalsCacheTag(owned.userId));

  const rows = await prisma.explorationInput.findMany({
    select: { stepId: true, updatedAt: true, values: true },
    where: { goalId: owned.goal.id, stepId: { in: [...stepIds] }, userId: owned.userId },
  });

  return {
    explorations: rows.flatMap((row) => {
      const values = explorationValuesSchema.safeParse(row.values);

      return values.success
        ? [{ stepId: row.stepId, updatedAt: row.updatedAt.toISOString(), values: values.data }]
        : [];
    }),
    status: "ready",
  };
}
