import "server-only";
import { type TransactionClient, and } from "@zoonk/db";

/**
 * A plan keeps this week's items as they were saved, so a renamed lesson's items still to do take
 * its new title here. Done items keep the title the learner saw. The caller holds the plans' lock.
 */
export async function retitleLessonPlanItems(
  tx: TransactionClient,
  { lessonId, title }: { lessonId: string; title: string },
): Promise<void> {
  await tx.orm.public.PlanItem.where((row) =>
    and(
      row.kind.eq("lesson"),
      row.lessonId.eq(lessonId),
      row.status.eq("todo"),
      row.titleSnapshot.neq(title),
    ),
  ).updateAndCount({ titleSnapshot: title });
}
