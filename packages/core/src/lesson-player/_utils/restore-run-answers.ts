import "server-only";
import { type ReadingScript } from "@zoonk/utils/reading-script";
import { z } from "zod";
import { inReaderScript } from "../../language/reading-script/_utils/in-reader-script";
import { type LessonStepAnswer, type LibraryLessonRun, lessonStepAnswerSchema } from "../contract";
import { type PlayableLibraryLesson, type PlayableLibraryStep } from "../playable-lesson";
import { NOT_CHECKED, toCheckResult, toSavedVerdict } from "./check-results";
import { type LessonAnswerVerdict, gradeLessonAnswer } from "./grade-lesson-answer";
import { type ProgressAttempt } from "./lesson-runs";

/** Its steps are written in `readingScript`, the learner's script for its `targetLanguage`. */
type RestoringLesson = Pick<PlayableLibraryLesson, "language" | "steps" | "targetLanguage"> & {
  readingScript: ReadingScript | null;
};

/** A typed or spoken answer's `text` is the learner's own words. */
const learnerText = ["text"];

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

  const answer = inReaderScript(parsed.data, {
    language: lesson.targetLanguage,
    learnerText,
    script: lesson.readingScript,
  });

  const verdict = await gradeLessonAnswer({ answer, lesson, step, useModel: false, userId });

  return verdict ? { answer, fromCode: true, verdict } : UNGRADED;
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

/**
 * Rebuilds each answer's result from what was saved, by code alone: no model call and no writes.
 * Saved tile text is stored in the language's stored script, so it's read in the lesson's script
 * before it's graded against the lesson's steps.
 */
export function restoreRunAnswers({
  attempts,
  lesson,
  userId,
}: {
  attempts: readonly ProgressAttempt[];
  lesson: RestoringLesson | null;
  userId: string;
}): Promise<LibraryLessonRun["answers"]> {
  return Promise.all(attempts.map((attempt) => restoreRunAnswer({ attempt, lesson, userId })));
}
