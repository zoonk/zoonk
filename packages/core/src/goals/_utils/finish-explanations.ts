import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { creditedGoals } from "../../sessions/_utils/plan-items";
import { moveActiveGoalAway } from "./goal-status";

/** Call in the lesson completion's transaction, after its learner mark; on true the caller expires the goal and learning profile tags. */
export async function finishExplanations(
  tx: TransactionClient,
  {
    lessonId,
    runOrganizationId,
    userId,
  }: { lessonId: string; runOrganizationId: string | null; userId: string },
): Promise<boolean> {
  const finished = await tx.goal.updateManyAndReturn({
    data: { status: "completed" },
    select: { id: true },
    where: {
      ...creditedGoals({ runOrganizationId, userId }),
      kind: "explain",
      plan: { items: { some: { lessonId } } },
      status: "active",
    },
  });

  await Promise.all(
    finished.map((goal) =>
      moveActiveGoalAway({ goalId: goal.id, status: "completed", tx, userId }),
    ),
  );

  return finished.length > 0;
}
