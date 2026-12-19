import "server-only";
import { type ReadingScript } from "@zoonk/utils/reading-script";
import { z } from "zod";
import { inReaderScript } from "../../language/reading-script/_utils/in-reader-script";
import { firstAssignments } from "../../library/activities/activity-answer-schema";
import { type LessonStepAnswer, type LibraryLessonRun, lessonStepAnswerSchema } from "../contract";
import { type PlayableLibraryLesson, type PlayableLibraryStep } from "../playable-lesson";
import { NOT_CHECKED, toCheckResult, toSavedVerdict } from "./check-results";
import { type LessonAnswerVerdict, gradeLessonAnswer } from "./grade-lesson-answer";
import { type ProgressAttempt } from "./lesson-runs";
import { type LessonTake } from "./lesson-takes";
import { type PracticeAnswer, type practiceAnswers } from "./practice-answers";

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

  const verdict = await gradeLessonAnswer({
    answer,
    lesson,
    savedIsCorrect: attempt.isCorrect,
    step,
    useModel: false,
    userId,
  });

  if (!verdict) {
    return UNGRADED;
  }

  const board = step.kind === "activity" && step.content.template === "matchPairs";

  const restored =
    board && answer.kind === "activity" && answer.answer.kind === "links"
      ? { ...answer, answer: firstAssignments(answer.answer) }
      : answer;

  return { answer: restored, fromCode: true, verdict };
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

function restoreLessonTake(take: LessonTake): LibraryLessonRun["answers"][number] {
  const disputed = take.disputedAt !== null;

  const verdict = {
    ...NOT_CHECKED,
    checked: !disputed,
    correctAnswer: take.targetText,
    score: disputed ? null : take.score,
  };

  return {
    answer: null,
    answeredAt: take.createdAt.toISOString(),
    isCorrect: false,
    result: {
      ...toCheckResult({ savedMistake: false, verdict }),
      answerText: take.transcript,
      ...(disputed && { disputed: true }),
    },
    stepId: take.questionId,
  };
}

function practiceResult(verdict: LessonAnswerVerdict, feedback: PracticeAnswer["writingFeedback"]) {
  if (feedback && verdict.readings?.kind === "shortWriting") {
    verdict.readings.feedback = feedback;
  }

  return { ...toCheckResult({ savedMistake: false, verdict }), answerText: verdict.answerText };
}

/**
 * Rebuilds each answer's result from what was saved, by code alone: no model call and no writes.
 * Saved tile text is stored in the language's stored script, so it's read in the lesson's script
 * before it's graded against the lesson's steps. Held and disputed takes join them, oldest first.
 */
export async function restoreRunAnswers({
  attempts,
  completions = [],
  lesson,
  takes,
  userId,
}: {
  attempts: readonly (ProgressAttempt & { id?: string })[];
  completions?: ReturnType<typeof practiceAnswers>;
  lesson: RestoringLesson | null;
  takes: readonly LessonTake[];
  userId: string;
}): Promise<LibraryLessonRun["answers"]> {
  const retries = new Map(
    completions.filter((item) => item.retryOf).map((item) => [item.retryOf, item]),
  );

  async function retried(
    id: string | undefined,
    original: Pick<LibraryLessonRun["answers"][number], "answeredAt" | "isCorrect" | "stepId">,
    counted: boolean,
  ) {
    const retry = retries.get(id);
    const step = retry && lesson?.steps.find((item) => item.id === original.stepId);

    if (!retry || !lesson || step?.kind !== "activity" || !step.content.practice) {
      return null;
    }

    const answer = inReaderScript(retry.answer, {
      language: lesson.targetLanguage,
      learnerText,
      script: lesson.readingScript,
    });

    const verdict = await gradeLessonAnswer({ answer, lesson, step, useModel: false, userId });

    return (
      verdict && {
        ...original,
        answer,
        counted,
        result: practiceResult(verdict, retry.writingFeedback),
      }
    );
  }

  const [answers, unscored] = await Promise.all([
    Promise.all(
      attempts.map(
        async (attempt) =>
          (await retried(
            attempt.id,
            {
              answeredAt: attempt.answeredAt.toISOString(),
              isCorrect: attempt.isCorrect,
              stepId: attempt.stepId,
            },
            true,
          )) ?? restoreRunAnswer({ attempt, lesson, userId }),
      ),
    ),
    Promise.all(
      completions
        .filter((item) => !item.retryOf)
        .map(async ({ answer, answeredAt, id, stepId, writingFeedback }) => {
          const latest = await retried(id, { answeredAt, isCorrect: false, stepId }, false);

          if (latest) {
            return latest;
          }

          const step = lesson?.steps.find((item) => item.id === stepId);

          if (step?.kind !== "activity" || !lesson) {
            return null;
          }

          const verdict = await gradeLessonAnswer({
            answer,
            lesson,
            step,
            useModel: false,
            userId,
          });

          if (!verdict || verdict.checked) {
            return null;
          }

          return {
            answer,
            answeredAt,
            isCorrect: false,
            result: practiceResult(verdict, writingFeedback),
            stepId,
          };
        }),
    ),
  ]);

  return [
    ...answers,
    ...unscored.filter((item) => item !== null),
    ...takes.map((take) => restoreLessonTake(take)),
  ].toSorted((a, b) => a.answeredAt.localeCompare(b.answeredAt));
}
