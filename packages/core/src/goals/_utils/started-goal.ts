import "server-only";
import { type TransactionClient, and } from "@zoonk/db";
import { type CardPlace } from "./card-goal";
import { getCourseGoalIds } from "./find-course-goal";

type GoalStart = {
  card?: CardPlace;
  courseStart?: { courseId: string };
  organizationId?: string | null;
  select: boolean;
  sourcePlanId?: string;
  userId: string;
};

/**
 * The learner's goal on the shared plan or course this one would start. `opens`: it becomes the
 * goal they study, as it does when they type an instrument they're already learning.
 */
export async function findStartedGoal(
  tx: TransactionClient,
  { card, courseStart, organizationId = null, select, sourcePlanId, userId }: GoalStart,
): Promise<{ goalId: string; opens: boolean } | null> {
  if (sourcePlanId) {
    const copy = await tx.orm.public.Goal.where({
      organizationId,
      sourcePlanId,
      status: "active",
      userId,
    })
      .select("id")
      .first();

    if (copy) {
      return { goalId: copy.id, opens: true };
    }
  }

  const goals = courseStart ? await getCourseGoalIds(tx, { organizationId, userId }) : null;
  const goalId = courseStart && goals?.get(courseStart.courseId);
  return goalId ? { goalId, opens: Boolean((card ?? sourcePlanId) && select) } : null;
}

/** A card that opened a goal older than itself has no goal of its own to say it was answered. */
export async function settleOpenedCard(
  tx: TransactionClient,
  { draftId }: CardPlace,
  userId: string,
): Promise<boolean> {
  const count = await tx.orm.public.OnboardingDraft.where((row) =>
    and(row.goals.none(), row.id.eq(draftId), row.userId.eq(userId)),
  ).deleteAndCount();

  return count > 0;
}
