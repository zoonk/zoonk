import { type LessonQuestionAnswerCompletion } from "@zoonk/ai/tasks/lessons/lesson-question";
import "server-only";
import { replaceEmDashes } from "@zoonk/utils/string";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSharedAnswerKey, saveSharedAnswer } from "./shared-answers";
import { findAudienceSwitchToShow } from "./tutor-audience";

export type CompleteLessonQuestionAnswerInput = LessonQuestionAnswerCompletion & {
  questionId: string;
  revision: number;
  /** Only the claim may decide sharing; never derive it from learner input. */
  shareAnswer?: boolean;
};

/** Only the claimed revision may save; the stored text must match what the learner saw streamed. */
export function saveCompletedAnswer({
  input,
  userId,
}: {
  input: CompleteLessonQuestionAnswerInput;
  userId: string;
}) {
  const { questionId, revision, shareAnswer, ...generated } = input;
  const completion = { ...generated, answer: replaceEmDashes(generated.answer) };

  const provenance = {
    generatedAt: new Date(completion.generatedAt),
    model: completion.model,
    promptVersion: completion.promptVersion,
    runId: completion.runId,
  };

  return writeLearnerChange({ userId }, async (transaction) => {
    const updated = await transaction.lessonQuestion.updateMany({
      data: {
        ...provenance,
        answer: completion.answer,
        finishReason: completion.finishReason,
        provider: completion.provider,
        status: "completed",
      },
      where: {
        generationRevision: revision,
        id: questionId,
        status: "running",
        thread: { userId },
      },
    });

    if (updated.count === 0) {
      return unchanged({ count: 0, switchId: null });
    }

    const question = await transaction.lessonQuestion.findUniqueOrThrow({
      where: { id: questionId },
    });

    const key = shareAnswer && getSharedAnswerKey({ hasPriorTurns: false, question });

    if (key) {
      await saveSharedAnswer({
        answer: completion.answer,
        key,
        provenance,
        question: question.question,
        questionId,
        transaction,
      });
    }

    // A change the buddy proposed in this answer stays the one under it.
    const switchId = question.planChangeId
      ? null
      : await findAudienceSwitchToShow({ question, transaction });

    if (switchId) {
      await transaction.lessonQuestion.update({
        data: { planChangeId: switchId },
        where: { id: questionId },
      });
    }

    return { count: updated.count, switchId };
  });
}
