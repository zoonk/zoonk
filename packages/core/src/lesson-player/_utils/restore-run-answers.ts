import { type ReadingScript } from "@zoonk/utils/reading-script";
import "server-only";
import { z } from "zod";
import { inReaderScript } from "../../language/reading-script/_utils/in-reader-script";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { firstAssignments } from "../../library/activities/activity-answer-schema";
import { type LessonStepAnswer, type LibraryLessonRun, lessonStepAnswerSchema } from "../contract";
import { type PlayableLibraryLesson, type PlayableLibraryStep } from "../playable-lesson";
import { NOT_CHECKED, toCheckResult, toSavedVerdict } from "./check-results";
import { type LessonAnswerVerdict, gradeLessonAnswer } from "./grade-lesson-answer";
import { findPlayableStepRows } from "./lesson-rows";
import { type ProgressAttempt, findLastLessonFinish } from "./lesson-runs";
import { type LessonTake } from "./lesson-takes";
import { loadPlayableSteps } from "./load-playable-steps";
import { type PracticeAnswer, type practiceAnswers } from "./practice-answers";
import { needsPrivateCheck } from "./private-check";
import { assignScene, lessonSeed } from "./shown-step-options";
import { withWritingFeedback } from "./writing-feedback";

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
}: {
  attempt: ProgressAttempt;
  lesson: RestoringLesson | null;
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
}: {
  attempt: ProgressAttempt;
  lesson: RestoringLesson | null;
}): Promise<LibraryLessonRun["answers"][number]> {
  const { answer, fromCode, verdict } = await regrade({ attempt, lesson });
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

function practiceResult(
  verdict: LessonAnswerVerdict,
  {
    writingFeedback: feedback,
    sketchDetails,
  }: Pick<PracticeAnswer, "writingFeedback" | "sketchDetails">,
) {
  if (verdict.readings?.kind === "sketch" && sketchDetails) {
    return {
      ...toCheckResult({
        savedMistake: false,
        verdict: { ...verdict, readings: { ...verdict.readings, ...sketchDetails } },
      }),
      answerText: null,
    };
  }

  return {
    ...toCheckResult({ savedMistake: false, verdict: withWritingFeedback(verdict, feedback) }),
    answerText: verdict.answerText,
  };
}

async function restorePrivateActivities({
  answered,
  learner,
  lesson,
}: {
  answered: ReadonlySet<string>;
  learner: LearnerScope;
  lesson: RestoringLesson | null;
}) {
  if (!lesson) {
    return null;
  }

  const stepIds = lesson.steps.flatMap((step) =>
    needsPrivateCheck(step) && answered.has(step.id) ? [step.id] : [],
  );

  if (stepIds.length === 0) {
    return lesson;
  }

  const rows = await findPlayableStepRows({ stepIds, userId: learner.userId });
  const source = rows[0]?.lesson;

  if (!source) {
    return lesson;
  }

  const [steps, finish] = await Promise.all([
    loadPlayableSteps({ lesson: source, rows }),
    findLastLessonFinish({ ...learner, lessonId: source.id }),
  ]);

  const seed = lessonSeed(learner.userId, source.id, finish);

  const assigned = new Map(
    steps.map((step) => [
      step.id,
      assignScene({ language: source.language, seed: `${seed}:${step.id}`, step }),
    ]),
  );

  return { ...lesson, steps: lesson.steps.map((step) => assigned.get(step.id) ?? step) };
}

/**
 * Rebuilds each answer's result from what was saved, by code alone: no model call and no writes.
 * Saved tile text is stored in the language's stored script, so it's read in the lesson's script
 * before it's graded against the lesson's steps. Held and disputed takes join them, oldest first.
 * `lesson` holds the screens as they're graded, private ones included.
 */
export async function restoreAnswers({
  attempts,
  completions = [],
  lesson,
  takes = [],
}: {
  attempts: readonly (ProgressAttempt & { id?: string })[];
  completions?: ReturnType<typeof practiceAnswers>;
  lesson: RestoringLesson | null;
  takes?: readonly LessonTake[];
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

    const verdict = await gradeLessonAnswer({ answer, lesson, step, useModel: false });

    return verdict && { ...original, answer, counted, result: practiceResult(verdict, retry) };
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
          )) ?? restoreRunAnswer({ attempt, lesson }),
      ),
    ),
    Promise.all(
      completions
        .filter((item) => !item.retryOf)
        .map(async ({ answer, answeredAt, id, stepId, writingFeedback, sketchDetails }) => {
          const latest = await retried(id, { answeredAt, isCorrect: false, stepId }, false);

          if (latest) {
            return latest;
          }

          const step = lesson?.steps.find((item) => item.id === stepId);

          if (step?.kind !== "activity" || !lesson) {
            return null;
          }

          const verdict = await gradeLessonAnswer({ answer, lesson, step, useModel: false });

          if (!verdict || verdict.checked) {
            return null;
          }

          return {
            answer,
            answeredAt,
            isCorrect: false,
            result: practiceResult(verdict, { sketchDetails, writingFeedback }),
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

export async function restoreRunAnswers({
  learner,
  lesson,
  ...saved
}: Parameters<typeof restoreAnswers>[0] & { learner: LearnerScope }) {
  const answered = [...saved.attempts, ...(saved.completions ?? [])].map((answer) => answer.stepId);

  return restoreAnswers({
    ...saved,
    lesson: await restorePrivateActivities({ answered: new Set(answered), learner, lesson }),
  });
}
