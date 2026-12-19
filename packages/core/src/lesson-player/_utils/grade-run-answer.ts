import "server-only";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type OnceGrade, gradeAnswerOnce } from "./grade-answer-once";
import { asksModel, gradeLessonAnswer, isUnlistedReply } from "./grade-lesson-answer";
import { type findPlayableStepRow } from "./lesson-rows";
import { type PracticeAnswer } from "./practice-answers";
import { loadSentReplies } from "./sent-replies";
import { excuseUncheckedAnswer } from "./unchecked-answers";
import { writingFeedback } from "./writing-feedback";

/**
 * A written answer or a reply no listed answer matches is graded once per attempt, claiming one of
 * the screen's model grades, only when the answer will be recorded. An answer no model checked is
 * excused, so the lesson still completes without it.
 */
export async function gradeRunAnswer({
  answer,
  attemptId,
  completed,
  durationMs,
  isRecorded,
  row,
  run,
  savedIsCorrect,
  step,
  userId,
}: {
  answer: LessonStepAnswer;
  attemptId: string;
  completed?: PracticeAnswer;
  durationMs: number;
  isRecorded: boolean;
  row: NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;
  run: { id: string; startedAt: Date };
  savedIsCorrect?: boolean;
  step: PlayableLibraryStep;
  userId: string;
}): Promise<{ grade: OnceGrade; status: "ready" } | { status: "invalid" | "retryable" }> {
  if (!isRecorded || !asksModel({ answer, lesson: row.lesson, step })) {
    const verdict = await gradeLessonAnswer({
      answer,
      lesson: row.lesson,
      savedIsCorrect,
      step,
      useModel: false,
      userId,
    });

    if (
      verdict?.readings?.kind === "shortWriting" &&
      step.kind === "activity" &&
      step.content.template === "shortWriting"
    ) {
      const { content } = step;
      const { readings } = verdict;

      const withFeedback = async () => {
        const feedback = completed
          ? completed.writingFeedback
          : await writingFeedback({
              attemptId,
              content,
              language: row.lesson.language,
              readings,
              userId,
            });

        return feedback ? { ...verdict, readings: { ...readings, feedback } } : verdict;
      };

      if (isRecorded) {
        return gradeAnswerOnce({
          answer,
          attemptId,
          durationMs,
          grade: withFeedback,
          // Claim the attempt, not a typed grade. Feedback spends one assist through runMetered.
          mayUseModel: false,
          stepId: step.id,
          userId,
        });
      }

      return { grade: { answer, durationMs, verdict: await withFeedback() }, status: "ready" };
    }

    return verdict
      ? { grade: { answer, durationMs, verdict }, status: "ready" }
      : { status: "invalid" };
  }

  const unlistedReply = isUnlistedReply({ answer, lesson: row.lesson, step });

  const graded = await gradeAnswerOnce({
    answer,
    attemptId,
    durationMs,
    grade: async (useModel) =>
      gradeLessonAnswer({
        answer,
        lesson: row.lesson,
        sentReplies:
          useModel && unlistedReply
            ? await loadSentReplies({ row, until: run.startedAt, userId })
            : undefined,
        step,
        useModel,
        userId,
      }),
    stepId: step.id,
    userId,
  });

  if (graded.status === "ready" && !graded.grade.verdict.checked) {
    await excuseUncheckedAnswer({ runId: run.id, stepId: row.id, userId });
  }

  return graded;
}
