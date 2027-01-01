import "server-only";
import { db } from "@zoonk/db";
import { WITH_EXAM, toExamReading } from "../exams/exam-reading";
import { toLearnerBlueprint } from "../exams/words/learner-exam";
import { GOAL_PRODUCT_SELECT } from "../products/goal-product";

/** The goal whose curriculum will be saved, with the exam's names in the goal's language. */
export async function loadCurriculumGoal(goalId: string) {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId },
    with: {
      examBlueprint: { with: WITH_EXAM },
      plan: { columns: { graph: true } },
      primaryCourse: {
        columns: {
          audience: true,
          country: true,
          id: true,
          organizationId: true,
          title: true,
          userId: true,
          visibility: true,
        },
      },
      sourceCourse: {
        columns: {
          format: true,
          id: true,
          organizationId: true,
          title: true,
          userId: true,
          visibility: true,
        },
      },
      ...GOAL_PRODUCT_SELECT.with,
      user: { columns: { isAnonymous: true } },
    },
  });

  if (!goal) {
    return null;
  }

  const examBlueprint =
    goal.examBlueprint &&
    (await toLearnerBlueprint({
      blueprint: toExamReading(goal.examBlueprint),
      language: goal.language,
      wording: "store",
    }));

  return { ...goal, examBlueprint };
}
