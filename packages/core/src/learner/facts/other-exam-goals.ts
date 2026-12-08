import { prisma } from "@zoonk/db";
import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { getExamName } from "../../exams/exam-name";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";

export type OtherExamGoal = { goalId: string; name: string; lessonIds: string[] };

/** GET-only, after ownership authorization. Holds only the lessons `goalId`'s plan also holds. */
export async function readOtherExamGoals(userId: string, goalId: string): Promise<OtherExamGoal[]> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const goals = await prisma.goal.findMany({
    include: {
      examBlueprint: { select: { id: true, language: true, name: true, role: true } },
      plan: {
        select: {
          items: {
            select: { lessonId: true },
            where: { kind: "lesson", lesson: { planItems: { some: { plan: { goalId } } } } },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
    where: { id: { not: goalId }, kind: "exam", status: { in: ["active", "paused"] }, userId },
  });

  return Promise.all(
    goals
      .flatMap((goal) => (goal.plan ? [{ goal, plan: goal.plan }] : []))
      .map(async ({ goal, plan }) => {
        const blueprint =
          goal.examBlueprint &&
          (await toLearnerBlueprint({ blueprint: goal.examBlueprint, language: goal.language }));

        return {
          goalId: goal.id,
          lessonIds: plan.items.flatMap((item) => item.lessonId ?? []),
          name: getExamName({ blueprint, goal }),
        };
      }),
  );
}
