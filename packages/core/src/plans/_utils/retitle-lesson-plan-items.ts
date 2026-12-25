import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";

/**
 * A plan keeps this week's items as they were saved, so a renamed lesson's items still to do take
 * its new title here. Done items keep the title the learner saw. The caller holds the plans' lock.
 */
export async function retitleLessonPlanItems(
  tx: TransactionClient,
  { lessonId, title }: { lessonId: string; title: string },
): Promise<void> {
  await tx
    .update(tables.planItems)
    .set({ titleSnapshot: title })
    .where(
      matching.planItems({
        kind: "lesson",
        lessonId,
        status: "todo",
        titleSnapshot: { ne: title },
      }),
    );
}
