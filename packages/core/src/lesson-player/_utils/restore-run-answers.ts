import "server-only";
import { z } from "zod";
import { type LessonStepAnswer, type LibraryLessonRun, lessonStepAnswerSchema } from "../contract";
import { type PlayableLibraryLesson, type PlayableLibraryStep } from "../playable-lesson";
import { NOT_CHECKED, toCheckResult, toSavedVerdict } from "./check-results";
import { type DisputedTake } from "./disputed-takes";
import { type LessonAnswerVerdict, gradeLessonAnswer } from "./grade-lesson-answer";
import { type ProgressAttempt } from "./lesson-runs";

type RestoringLesson = Pick<PlayableLibraryLesson, "language" | "steps" | "targetLanguage">;

type RegradedAnswer = {
  answer: LessonStepAnswer | null;
  fromCode: boolean;
  verdict: LessonAnswerVerdict;
};

const recordingSchema = z.object({ kind: z.literal("spoken"), transcript: z.string() });

const UNGRADED: RegradedAnswer = { answer: null, fromCode: false, verdict: NOT_CHECKED };

function readRecording({
  saved,
  step,
}: {
  saved: ProgressAttempt["answer"];
  step: PlayableLibraryStep | undefined;
}): RegradedAnswer | null {
  const recording = recordingSchema.safeParse(saved);

  if (!recording.success) {
    return null;
  }

  const targetText = step?.kind === "spokenAnswer" ? step.content.targetText : null;

  return {
    ...UNGRADED,
    verdict: { ...NOT_CHECKED, answerText: recording.data.transcript, correctAnswer: targetText },
  };
}

async function regrade({
  attempt,
  lesson,
  userId,
}: {
  attempt: ProgressAttempt;
  lesson: RestoringLesson | null;
  userId: string;
}): Promise<RegradedAnswer> {
  const step = lesson?.steps.find((item) => item.id === attempt.stepId);
  const recording = readRecording({ saved: attempt.answer, step });

  if (recording) {
    return recording;
  }

  const parsed = lessonStepAnswerSchema.safeParse(attempt.answer);

  if (!parsed.success || !lesson || !step) {
    return UNGRADED;
  }

  const verdict = await gradeLessonAnswer({
    answer: parsed.data,
    lesson,
    step,
    useModel: false,
    userId,
  });

  return verdict ? { answer: parsed.data, fromCode: true, verdict } : UNGRADED;
}

async function restoreRunAnswer({
  attempt,
  lesson,
  userId,
}: {
  attempt: ProgressAttempt;
  lesson: RestoringLesson | null;
  userId: string;
}): Promise<LibraryLessonRun["answers"][number]> {
  const { answer, fromCode, verdict } = await regrade({ attempt, lesson, userId });
  const saved = toSavedVerdict({ fromCode, saved: attempt, verdict });

  return {
    answer,
    answeredAt: attempt.answeredAt.toISOString(),
    isCorrect: attempt.isCorrect,
    result: {
      ...toCheckResult({ savedMistake: false, verdict: saved }),
      answerText: saved.answerText,
    },
    stepId: attempt.stepId,
  };
}

/** A disputed take is answered without a verdict, so the lesson goes on past it instead of asking the sentence again. */
function restoreDisputedTake(take: DisputedTake): LibraryLessonRun["answers"][number] {
  const verdict = { ...NOT_CHECKED, answerText: take.transcript, correctAnswer: take.targetText };

  return {
    answer: null,
    answeredAt: take.createdAt.toISOString(),
    isCorrect: false,
    result: {
      ...toCheckResult({ savedMistake: false, verdict }),
      answerText: verdict.answerText,
      disputed: true,
    },
    stepId: take.questionId,
  };
}

/**
 * Rebuilds each answer's result from what was saved, by code alone: no model call and no writes.
 * Disputed takes join them, oldest first.
 */
export async function restoreRunAnswers({
  attempts,
  disputed,
  lesson,
  userId,
}: {
  attempts: readonly ProgressAttempt[];
  disputed: readonly DisputedTake[];
  lesson: RestoringLesson | null;
  userId: string;
}): Promise<LibraryLessonRun["answers"]> {
  const answers = await Promise.all(
    attempts.map((attempt) => restoreRunAnswer({ attempt, lesson, userId })),
  );

  return [...answers, ...disputed.map((take) => restoreDisputedTake(take))].toSorted((a, b) =>
    a.answeredAt.localeCompare(b.answeredAt),
  );
}
