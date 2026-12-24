import { type LessonQuestion, type TransactionClient, found } from "@zoonk/db";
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
  await transaction.orm.public.TutorSharedAnswer.createAndCount(
    [{ ...key, ...provenance, answer, question }],
    { onConflict: "skip" },
  );

  const shared = await transaction.orm.public.TutorSharedAnswer.where(key).firstOrThrow();

  await found(
    transaction.orm.public.LessonQuestion.where({ id: questionId }).updateAll({
      sharedAnswerId: shared.id,
    }),
  );
}
