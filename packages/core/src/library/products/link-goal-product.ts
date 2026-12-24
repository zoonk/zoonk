import "server-only";
import { prisma } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";

export type GoalProductLink = { productId: string; productReleaseId: string | null };

/**
 * Internal workflow bridge for research: the goal must come from the run researching it. Records
 * that research decided, so the skill graph stops waiting; `null` links nothing and keeps an
 * earlier link. A goal reaches its product's pages through `productId`, not `GoalSource` rows,
 * so the pages a product adds later reach it too.
 */
export async function linkGoalToProduct({
  goalId,
  link,
}: {
  goalId: string;
  link: GoalProductLink | null;
}): Promise<boolean> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).select("userId").first();

  if (!goal) {
    return false;
  }

  return writeLearnerChange({ goalIds: [goalId], userId: goal.userId }, async (tx) => {
    const count = await tx.orm.public.Goal.where({ id: goalId }).updateAndCount({
      productCheckedAt: new Date(),
      ...link,
    });

    return count > 0 ? true : unchanged(false);
  });
}
