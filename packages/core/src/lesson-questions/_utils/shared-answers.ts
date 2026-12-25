import { type LessonQuestion, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import "server-only";
import { type LessonScreenSuggestion } from "../contract";
import { getQuestionMistakeId } from "./mistake-scope";

export type SharedAnswerKey = { stepId: string; suggestion: LessonScreenSuggestion };

type SharedQuestion = Pick<
  LessonQuestion,
  "contextKind" | "contextSnapshot" | "libraryStepId" | "suggestion"
>;

/** Only first-turn screen suggestions can share answers; typed learner text and follow-ups must remain private. */
export function getSharedAnswerKey({
  hasPriorTurns,
  question,
}: {
  hasPriorTurns: boolean;
  question: SharedQuestion;
}): SharedAnswerKey | null {
  if (
    getQuestionMistakeId(question.contextSnapshot) !== undefined ||
    question.contextKind !== "step" ||
    !question.libraryStepId ||
    !question.suggestion ||
    hasPriorTurns
  ) {
    return null;
  }

  return { stepId: question.libraryStepId, suggestion: question.suggestion };
}

export async function saveSharedAnswer({
  answer,
  key,
  provenance,
  question,
  questionId,
  transaction,
}: {
  answer: string;
  key: SharedAnswerKey;
  provenance: { generatedAt: Date; model: string; promptVersion: string; runId: string };
  question: string;
  questionId: string;
  transaction: TransactionClient;
}) {
  await transaction
    .insert(tables.tutorSharedAnswers)
    .values([{ ...key, ...provenance, answer, question }])
    .onConflictDoNothing();

  const shared = foundRow(
    await transaction.query.tutorSharedAnswers.findFirst({ where: { ...key } }),
  );

  foundRow(
    await transaction
      .update(tables.lessonQuestions)
      .set({ sharedAnswerId: shared.id })
      .where(eq(tables.lessonQuestions.id, questionId))
      .returning({ id: tables.lessonQuestions.id }),
  );
}
