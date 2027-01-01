import "server-only";
import { type TransactionClient, matching, sameAs, tables } from "@zoonk/db";
import { type CardPlace } from "./card-goal";
import { type ExamPageOrigin } from "./create-goal-records";
import { getCourseGoalIds } from "./find-course-goal";
import { findExamGoal } from "./find-exam-goal";

type GoalStart = {
  card?: CardPlace;
  courseStart?: { courseId: string };
  /** The goal itself is the one a typed exam makes. */
  examPage?: ExamPageOrigin;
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
  { card, courseStart, examPage, organizationId = null, select, sourcePlanId, userId }: GoalStart,
): Promise<{ goalId: string; opens: boolean } | null> {
  if (sourcePlanId) {
    const copy = await tx.query.goals.findFirst({
      columns: { id: true },
      where: { organizationId: sameAs(organizationId), sourcePlanId, status: "active", userId },
    });

    if (copy) {
      return { goalId: copy.id, opens: true };
    }
  }

  if (examPage) {
    const goalId = await findExamGoal(tx, { ...examPage, organizationId, userId });
    return goalId ? { goalId, opens: false } : null;
  }

  const courseId = courseStart?.courseId;
  const goals = courseId ? await getCourseGoalIds(tx, { organizationId, userId }) : null;
  const goalId = courseId && goals?.get(courseId);
  return goalId ? { goalId, opens: Boolean((card ?? sourcePlanId) && select) } : null;
}

/** A card that opened a goal older than itself has no goal of its own to say it was answered. */
export async function settleOpenedCard(
  tx: TransactionClient,
  { draftId }: CardPlace,
  userId: string,
): Promise<boolean> {
  const { rowCount } = await tx
    .delete(tables.onboardingDrafts)
    .where(matching.onboardingDrafts({ goals: false, id: draftId, userId }));

  const count = rowCount ?? 0;

  return count > 0;
}
