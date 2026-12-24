import { and, prisma } from "@zoonk/db";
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

  const goals = await prisma.orm.public.Goal.where((row) =>
    and(
      row.id.neq(goalId),
      row.kind.eq("exam"),
      row.status.in(["active", "paused"]),
      row.userId.eq(userId),
    ),
  )
    .orderBy((row) => row.createdAt.asc())
    .include("examBlueprint", (rows) => rows.select("id", "language", "name", "role"))
    .include("plan", (rows) =>
      rows.select("id").include("items", (items) =>
        items
          .where((row) =>
            and(
              row.kind.eq("lesson"),
              row.lesson.some((entry) =>
                entry.planItems.some((planItem) =>
                  planItem.plan.some((planRow) => planRow.goalId.eq(goalId)),
                ),
              ),
            ),
          )
          .select("lessonId"),
      ),
    )
    .all();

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
