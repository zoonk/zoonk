import "server-only";
import { type Goal, db } from "@zoonk/db";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { type LearnerScope, goalsOf } from "../../learner/_utils/learner-scope";
import { type TutorSubject } from "./tutor-subject";

/** A call keeps to its own goal, so a plan's tools never act on a goal the call wasn't for. */
async function findScreenGoalId({
  learner,
  subject,
}: {
  learner: LearnerScope;
  subject: TutorSubject;
}) {
  if (subject.kind === "call") {
    return subject.call.goalId;
  }

  const { organizationId, userId } = learner;

  return (
    (subject.kind === "mock" ? subject.goalId : null) ??
    findActiveGoalId(userId, undefined, db, organizationId)
  );
}

/**
 * Screen subjects use the learner's active goal; plan/subject/mock targets retain their own goal,
 * and a call only its own. Null without one.
 */
export async function findSubjectGoal({
  learner,
  subject,
}: {
  learner: LearnerScope;
  subject: TutorSubject;
}): Promise<Goal | null> {
  if (subject.kind === "plan" || subject.kind === "subject") {
    return subject.goal;
  }

  const goalId = await findScreenGoalId({ learner, subject });

  const goal = goalId
    ? await db.query.goals.findFirst({ where: { id: goalId, ...goalsOf(learner) } })
    : null;

  return goal ?? null;
}
