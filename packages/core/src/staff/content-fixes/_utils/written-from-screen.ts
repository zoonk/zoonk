import { type TransactionClient } from "@zoonk/db";

/** What a screen fix deletes: answers explained and tutor answers shared, written from the old screen. */
export async function writtenFromScreen(db: TransactionClient, stepId: string) {
  const [explanations, tutorAnswers] = await Promise.all([
    db.answerExplanation.count({ where: { stepId } }),
    db.tutorSharedAnswer.count({ where: { stepId } }),
  ]);

  return [
    ...(explanations > 0
      ? [{ count: explanations, kind: "answerExplanationsDeleted" as const, stepId }]
      : []),
    ...(tutorAnswers > 0
      ? [{ count: tutorAnswers, kind: "tutorAnswersDeleted" as const, stepId }]
      : []),
  ];
}

export async function deleteWrittenFromScreens(
  tx: TransactionClient,
  stepIds: readonly string[],
): Promise<void> {
  await tx.answerExplanation.deleteMany({ where: { stepId: { in: [...stepIds] } } });
  await tx.tutorSharedAnswer.deleteMany({ where: { stepId: { in: [...stepIds] } } });
  await tx.stepPresentation.deleteMany({ where: { stepId: { in: [...stepIds] } } });
}
