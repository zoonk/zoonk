import "server-only";
import { type ClaimSubject } from "../../entitlements/_utils/find-sponsor";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type OnceGrade, gradeAnswerOnce } from "./grade-answer-once";
import { type LessonLanguage, asksModel, gradeLessonAnswer } from "./grade-lesson-answer";
import { findSharedVerdict } from "./grade-typed-step";

/**
 * Grades a lesson's screen answered outside its lesson, asking a model only when code can't tell.
 */
export async function gradeScreenOnce({
  answer,
  attemptId,
  durationMs,
  lesson,
  step,
  subject,
  userId,
}: {
  answer: LessonStepAnswer;
  attemptId: string;
  durationMs: number;
  lesson: LessonLanguage;
  step: PlayableLibraryStep;
  subject: ClaimSubject;
  userId: string;
}): Promise<{ grade: OnceGrade; status: "ready" } | { status: "invalid" | "retryable" }> {
  const grade = (useModel: boolean) =>
    gradeLessonAnswer({ answer, lesson, step, useModel, userId });

  if (asksModel({ answer, lesson, step })) {
    return gradeAnswerOnce({
      answer,
      attemptId,
      durationMs,
      findShared: () => findSharedVerdict({ answer, lesson, step }),
      grade,
      stepId: step.id,
      subject,
      userId,
    });
  }

  const verdict = await grade(false);

  return verdict
    ? { grade: { answer, durationMs, verdict }, status: "ready" }
    : { status: "invalid" };
}
