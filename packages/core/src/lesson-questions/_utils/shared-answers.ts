// oxlint-disable-next-line zoonk/no-current-prompt-version -- The go-deeper cache must skip older replies that ask for clarification.
import { getLessonQuestionPromptVersion } from "@zoonk/ai/tasks/lessons/lesson-question";
import { type LessonQuestionContextSnapshot } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type LessonQuestion, type TransactionClient } from "@zoonk/db";
import "server-only";
import { type LessonScreenSuggestion } from "../contract";
import { getLessonScreen } from "./lesson-screen";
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

export async function readSharedAnswer({
  context,
  key,
  transaction,
}: {
  context: LessonQuestionContextSnapshot;
  key: SharedAnswerKey;
  transaction: TransactionClient;
}) {
  const currentVersion =
    key.suggestion === "deeper"
      ? getLessonQuestionPromptVersion(getLessonScreen(context))
      : undefined;

  return transaction.tutorSharedAnswer.findUnique({
    where: { promptVersion: currentVersion, stepSuggestion: key },
  });
}

/** The first answer for the current prompt wins. */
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
  const data = { ...provenance, answer, question };

  if (key.suggestion === "deeper") {
    await transaction.tutorSharedAnswer.updateMany({
      data,
      where: { ...key, promptVersion: { not: provenance.promptVersion } },
    });
  }

  await transaction.tutorSharedAnswer.createMany({
    data: [{ ...key, ...data }],
    skipDuplicates: true,
  });

  const shared = await transaction.tutorSharedAnswer.findUniqueOrThrow({
    where: { stepSuggestion: key },
  });

  await transaction.lessonQuestion.update({
    data: { sharedAnswerId: shared.id },
    where: { id: questionId },
  });
}
