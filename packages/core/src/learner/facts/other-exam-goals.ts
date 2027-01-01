import { db } from "@zoonk/db";
import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { getExamName } from "../../exams/exam-name";
import { toExamReading } from "../../library/exams/exam-reading";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";

export type OtherExamGoal = { goalId: string; name: string; lessonIds: string[] };

/** GET-only, after ownership authorization. Holds only the lessons `goalId`'s plan also holds. */
export async function readOtherExamGoals(userId: string, goalId: string): Promise<OtherExamGoal[]> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const goals = await db.query.goals.findMany({
    orderBy: { createdAt: "asc" },
    where: { id: { ne: goalId }, kind: "exam", status: { in: ["active", "paused"] }, userId },
    with: {
      examBlueprint: {
        columns: { id: true, language: true, role: true },
        with: { exam: { columns: { name: true } } },
      },
      plan: {
        columns: {},
        with: {
          items: {
            columns: { lessonId: true },
            where: { kind: "lesson", lesson: { planItems: { plan: { goalId } } } },
          },
        },
      },
    },
  });

  return Promise.all(
    goals
      .flatMap((goal) => (goal.plan ? [{ goal, plan: goal.plan }] : []))
      .map(async ({ goal, plan }) => {
        const blueprint =
          goal.examBlueprint &&
          (await toLearnerBlueprint({
            blueprint: toExamReading(goal.examBlueprint),
            language: goal.language,
          }));

        return {
          goalId: goal.id,
          lessonIds: plan.items.flatMap((item) => item.lessonId ?? []),
          name: getExamName({ blueprint, goal }),
        };
      }),
  );
}
