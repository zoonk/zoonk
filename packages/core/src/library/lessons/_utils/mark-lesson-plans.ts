import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { markPlanSourcesChanged } from "../../../learner/_utils/mark-learner-changed";
import { resolvePlanInputDependents } from "../../../plans/_utils/plan-input-dependencies";

/** Marks every plan that reads the lesson or its skills, inside the write that changes it. */
export async function markPlansReadingLesson(
  tx: TransactionClient,
  lesson: { id: string; skills: readonly { skillId: string }[] },
): Promise<void> {
  const planIds = await resolvePlanInputDependents(tx, {
    lessonIds: [lesson.id],
    skillIds: lesson.skills.map(({ skillId }) => skillId),
  });

  await markPlanSourcesChanged(tx, { planIds });
}
