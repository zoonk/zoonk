import "server-only";
import { db, eq, tables } from "@zoonk/db";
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
  const goal = await db.query.goals.findFirst({ columns: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return false;
  }

  return writeLearnerChange({ goalIds: [goalId], userId: goal.userId }, async (tx) => {
    const { rowCount } = await tx
      .update(tables.goals)
      .set({ productCheckedAt: new Date(), ...link })
      .where(eq(tables.goals.id, goalId));

    return rowCount ? true : unchanged(false);
  });
}
