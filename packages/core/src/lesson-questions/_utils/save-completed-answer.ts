import { type LessonQuestionAnswerCompletion } from "@zoonk/ai/tasks/lessons/lesson-question";
import "server-only";
import { replaceEmDashes } from "@zoonk/utils/string";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { questionsOf } from "./questions-of";
import { getSharedAnswerKey, saveSharedAnswer } from "./shared-answers";

export type CompleteLessonQuestionAnswerInput = LessonQuestionAnswerCompletion & {
  questionId: string;
  revision: number;
  /** Only the claim may decide sharing; never derive it from learner input. */
  shareAnswer?: boolean;
};

/** Only the claimed revision may save; the stored text must match what the learner saw streamed. */
export function saveCompletedAnswer({
  input,
  learner,
}: {
  input: CompleteLessonQuestionAnswerInput;
  learner: LearnerScope;
}) {
  const { questionId, revision, shareAnswer, ...generated } = input;
  const completion = { ...generated, answer: replaceEmDashes(generated.answer) };

  const provenance = {
    generatedAt: new Date(completion.generatedAt),
    model: completion.model,
    promptVersion: completion.promptVersion,
    runId: completion.runId,
  };

  return writeLearnerChange({ userId: learner.userId }, async (transaction) => {
    const updated = await transaction.orm.public.LessonQuestion.where(questionsOf(learner))
      .where({ generationRevision: revision, id: questionId, status: "running" })
      .updateAndCount({
        ...provenance,
        answer: completion.answer,
        finishReason: completion.finishReason,
        provider: completion.provider,
        status: "completed",
      });

    if (updated === 0) {
      return unchanged({ count: 0 });
    }

    const question = await transaction.orm.public.LessonQuestion.where({
      id: questionId,
    }).firstOrThrow();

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

    return { count: updated };
  });
}
