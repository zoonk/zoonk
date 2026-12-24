import "server-only";
import { type TransactionClient, and, related } from "@zoonk/db";
import { oweLessonFigures } from "../lesson-questions/figures/claim-figures";
import { getOutlineStaleBefore } from "../lookahead/_utils/lessons-asked";
import { findPlanFirstLessonId } from "../plans/_utils/plan-first-lesson";
import { type FollowUp } from "./follow-up-contract";
import { oweFollowUps } from "./owe-follow-ups";

/** The learner opens the plan's first lesson next, so it's written on its own, ahead of the rest of the day. */
export async function getFirstLessonWrite({
  db,
  goalId,
}: {
  db: TransactionClient;
  goalId: string;
}): Promise<FollowUp[]> {
  const lessonId = await findPlanFirstLessonId({ db, goalId });
  return lessonId ? [{ input: { lessonId }, kind: "writeLesson" }] : [];
}

/**
 * For a plan write that brought in lessons the learner's ask waited on while their outline was
 * written. They're owed under that same ask, which this never renews, so background re-plans can't
 * keep an ask alive past its window.
 */
export async function oweAskedLessons({
  db,
  goalId,
}: {
  db: TransactionClient;
  goalId: string;
}): Promise<void> {
  const plan = await db.orm.public.Plan.where((row) =>
    and(row.goalId.eq(goalId), row.lessonsAskedAt.gt(getOutlineStaleBefore(new Date()))),
  )
    .select("lessonsAskedAt")
    .include("goal", (goal) => goal.select("userId"))
    .first();

  if (!plan?.lessonsAskedAt) {
    return;
  }

  const { userId } = related(plan.goal);
  const lessonsAskedAt = plan.lessonsAskedAt.getTime();

  await oweLessonFigures({ goalId, tx: db, userId });

  await oweFollowUps({
    db,
    followUps: [
      { input: { goalId, lessonsAskedAt }, kind: "prepareGoalLessons" },
      ...(await getFirstLessonWrite({ db, goalId })),
    ],
    userId,
  });
}
