import "server-only";
import { prisma } from "@zoonk/db";
import { toLearnerBlueprint } from "../exams/words/learner-exam";
import { GOAL_PRODUCT_SELECT } from "../products/goal-product";

/** The goal whose curriculum will be saved, with the exam's names in the goal's language. */
export async function loadCurriculumGoal(goalId: string) {
  const goal = await prisma.goal.findUnique({
    include: {
      examBlueprint: true,
      plan: { select: { graph: true } },
      primaryCourse: {
        select: {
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
        select: {
          format: true,
          id: true,
          organizationId: true,
          title: true,
          userId: true,
          visibility: true,
        },
      },
      ...GOAL_PRODUCT_SELECT,
      user: { select: { isAnonymous: true } },
    },
    where: { id: goalId },
  });

  if (!goal) {
    return null;
  }

  const examBlueprint =
    goal.examBlueprint &&
    (await toLearnerBlueprint({
      blueprint: goal.examBlueprint,
      language: goal.language,
      wording: "store",
    }));

  return { ...goal, examBlueprint };
}
