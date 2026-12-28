import { type LessonQuestionAnswerCompletion } from "@zoonk/ai/tasks/lessons/lesson-question";
import { matching, tables } from "@zoonk/db";
import "server-only";
import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { toProvenanceData } from "../../library/_utils/library-rows";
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

  const provenance = toProvenanceData(completion);

  return writeLearnerChange<boolean>({ userId: learner.userId }, async (transaction) => {
    const [question] = await transaction
      .update(tables.lessonQuestions)
      .set({
        ...provenance,
        answer: completion.answer,
        finishReason: completion.finishReason,
        provider: completion.provider,
        status: "completed",
      })
      .where(
        matching.lessonQuestions({
          generationRevision: revision,
          id: questionId,
          status: "running",
          ...questionsOf(learner),
        }),
      )
      .returning();

    if (!question) {
      return unchanged(false);
    }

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

    return true;
  });
}
