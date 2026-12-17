import { type PlanItem, type TransactionClient } from "@zoonk/db";
import { after } from "next/server";
import { awardCourseCertificates } from "../../certificates/_utils/award-course-certificate";
import { awardLanguageLevelCertificates } from "../../certificates/_utils/award-language-certificates";
import { oweFirstSetLessons } from "../../follow-ups/owe-goal-lessons";
import { trackLessonCanDos } from "../../language/units/can-do-events";
import { skipSettledLessonBlocks } from "./skip-tested-out-blocks";

async function awardPlanCertificates(
  tx: TransactionClient,
  finished: readonly Pick<PlanItem, "id" | "kind" | "phase" | "planId">[],
) {
  const input = { attributableIds: finished.map(({ id }) => id), finished };
  const language = await awardLanguageLevelCertificates(tx, input);
  const course = await awardCourseCertificates(tx, input);
  return [...language, ...course];
}

/** Only owned todo items change; tested-out and completed items keep their status and date. */
export async function completePlanItem(
  tx: TransactionClient,
  { now, planItemId, userId }: { now: Date; planItemId: string; userId: string },
) {
  const checked = await tx.planItem.updateManyAndReturn({
    data: { completedAt: now, status: "done" },
    select: { id: true, kind: true, lessonId: true, phase: true, planId: true },
    where: { id: planItemId, plan: { goal: { userId } }, status: "todo" },
  });

  const certificateCodes = await awardPlanCertificates(tx, checked);
  return { certificateCodes, completed: checked.length > 0 };
}

export type CheckedLanguageGoal = { id: string };

export type CompletedLessonItems = {
  certificateCodes: string[];
  languageGoals: CheckedLanguageGoal[];
  planItemIds: string[];
};

/** Completes all owned plan occurrences of the lesson, set-aside ones included, since the learner studied it; scheduleLessonCanDos must run after commit for returned language goals. */
export async function completeLessonPlanItems(
  tx: TransactionClient,
  { lessonId, now, userId }: { lessonId: string; now: Date; userId: string },
): Promise<CompletedLessonItems> {
  const provisional = await tx.$queryRaw<{ id: string }[]>`
    SELECT i.id FROM plan_items i JOIN plans p ON p.id = i.plan_id JOIN goals g ON g.id = p.goal_id
    WHERE i.lesson_id = ${lessonId}::uuid AND g.user_id = ${userId}::uuid AND i.status = 'tested_out'
    AND EXISTS (SELECT 1 FROM plan_changes c WHERE c.plan_id = p.id AND c.kind = 'testedOut'
      AND c.status = 'applied' AND c.payload ? 'startedPastSkillIds' AND (c.payload->'planItemIds') ? i.id::text)
  `;

  const checked = await tx.planItem.updateManyAndReturn({
    data: { completedAt: now, status: "done" },
    select: { id: true, kind: true, lessonId: true, phase: true, planId: true },
    where: {
      OR: [
        { status: { in: ["todo", "skipped"] } },
        { id: { in: provisional.map((item) => item.id) }, status: "testedOut" },
      ],
      lessonId,
      plan: { goal: { userId } },
    },
  });

  await skipSettledLessonBlocks(tx, { lessonIds: [lessonId], userId });

  if (checked.length === 0) {
    return { certificateCodes: [], languageGoals: [], planItemIds: [] };
  }

  const certificateCodes = await awardPlanCertificates(tx, checked);

  await oweFirstSetLessons(tx, { planIds: [...new Set(checked.map((item) => item.planId))] });

  const languageGoals = await tx.goal.findMany({
    select: { id: true },
    where: { kind: "language", plan: { id: { in: checked.map((item) => item.planId) } } },
  });

  return { certificateCodes, languageGoals, planItemIds: checked.map((item) => item.id) };
}

/** Call after the completion transaction commits so the checks see its plan items. */
export function scheduleLessonCanDos({
  goals,
  lessonId,
  userId,
}: {
  goals: readonly CheckedLanguageGoal[];
  lessonId: string;
  userId: string;
}): void {
  if (goals.length > 0) {
    after(() => trackLessonCanDos({ goals, lessonId, userId }));
  }
}
