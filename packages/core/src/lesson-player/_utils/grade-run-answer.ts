import "server-only";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type OnceGrade, gradeAnswerOnce } from "./grade-answer-once";
import { asksModel, gradeLessonAnswer } from "./grade-lesson-answer";
import { findSharedVerdict } from "./grade-typed-step";
import { type findPlayableStepRow } from "./lesson-rows";
import { type PracticeAnswer } from "./practice-answers";
import { loadSentReplies } from "./sent-replies";
import { excuseUncheckedAnswer } from "./unchecked-answers";
import { withWritingFeedback, writingGrade } from "./writing-feedback";

/**
 * A written answer or a built line no listed answer matches is graded once per attempt, claiming one of
 * the screen's model grades, only when the answer will be recorded. An answer no model checked is
 * excused, so the lesson still completes without it.
 */
export async function gradeRunAnswer({
  answer,
  attemptId,
  completed,
  durationMs,
  isRecorded,
  organizationId,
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
  organizationId?: string;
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

    if (completed?.sketchDetails && verdict?.readings?.kind === "sketch") {
      return {
        grade: {
          answer,
          durationMs,
          verdict: { ...verdict, readings: { ...verdict.readings, ...completed.sketchDetails } },
        },
        status: "ready",
      };
    }

    if (completed && verdict?.readings?.kind === "speak") {
      return {
        grade: {
          answer,
          durationMs,
          verdict: withWritingFeedback(verdict, completed.writingFeedback),
        },
        status: "ready",
      };
    }

    const withFeedback = writingGrade({
      attemptId,
      completed,
      language: row.lesson.language,
      row,
      step,
      userId,
      verdict,
    });

    if (withFeedback) {
      if (!completed) {
        return gradeAnswerOnce({
          admission: "assist",
          answer,
          attemptId,
          durationMs,
          grade: withFeedback,
          stepId: step.id,
          subject: { lessonId: row.lessonId },
          userId,
        });
      }

      return { grade: { answer, durationMs, verdict: await withFeedback() }, status: "ready" };
    }

    return verdict
      ? { grade: { answer, durationMs, verdict }, status: "ready" }
      : { status: "invalid" };
  }

  const graded = await gradeAnswerOnce({
    answer,
    attemptId,
    durationMs,
    findShared: () => findSharedVerdict({ answer, lesson: row.lesson, step }),
    grade: async (useModel) =>
      gradeLessonAnswer({
        answer,
        lesson: row.lesson,
        sentReplies:
          useModel && answer.kind === "reply"
            ? await loadSentReplies({ organizationId, row, until: run.startedAt, userId })
            : undefined,
        step,
        useModel,
        userId,
      }),
    stepId: step.id,
    subject: { lessonId: row.lessonId },
    userId,
  });

  if (graded.status === "ready" && !graded.grade.verdict.checked) {
    await excuseUncheckedAnswer({ runId: run.id, stepId: row.id, userId });
  }

  return graded;
}
