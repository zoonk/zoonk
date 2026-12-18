import "server-only";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type OnceGrade, gradeAnswerOnce } from "./grade-answer-once";
import { asksModel, gradeLessonAnswer, isUnlistedReply } from "./grade-lesson-answer";
import { type findPlayableStepRow } from "./lesson-rows";
import { loadSentReplies } from "./sent-replies";
import { excuseUncheckedAnswer } from "./unchecked-answers";

/**
 * A written answer or a reply no listed answer matches is graded once per attempt, claiming one of
 * the screen's model grades, only when the answer will be recorded. A reply no model checked is
 * excused, so the lesson still completes without it.
 */
export async function gradeRunAnswer({
  answer,
  attemptId,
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

  if (
    graded.status === "ready" &&
    !graded.grade.verdict.checked &&
    isUnlistedReply({ answer: graded.grade.answer, lesson: row.lesson, step })
  ) {
    await excuseUncheckedAnswer({ runId: run.id, stepId: row.id });
  }

  return graded;
}
