import "server-only";
import { prisma, related } from "@zoonk/db";
import { toLearnerBlueprint } from "../exams/words/learner-exam";
import { withGoalProduct } from "../products/goal-product";

/** The goal whose curriculum will be saved, with the exam's names in the goal's language. */
export async function loadCurriculumGoal(goalId: string) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .with(withGoalProduct)
    .include("examBlueprint")
    .include("plan", (plan) => plan.select("graph"))
    .include("primaryCourse", (course) =>
      course.select("audience", "country", "id", "organizationId", "title", "userId", "visibility"),
    )
    .include("sourceCourse", (course) =>
      course.select("format", "id", "organizationId", "title", "userId", "visibility"),
    )
    .include("user", (user) => user.select("isAnonymous"))
    .first();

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

  return { ...goal, examBlueprint, user: related(goal.user) };
}
