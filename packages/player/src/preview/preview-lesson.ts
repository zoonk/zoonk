import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { createUuid } from "@zoonk/utils/uuid";
import {
  type LessonPlayerAdapters,
  type LessonRunAnswers,
  type LessonStartOutcome,
} from "../lesson/lesson-player-types";

export const PREVIEW_LEARNER_ID = "preview";

function startedRun(answers: LessonRunAnswers): Extract<LessonStartOutcome, { reason: "started" }> {
  return {
    answers,
    clockId: null,
    hyperdrive: { knownStepIds: [], streak: 0 },
    learnerId: PREVIEW_LEARNER_ID,
    reason: "started",
    replay: false,
    runId: createUuid(),
    saved: false,
    startedAt: new Date().toISOString(),
  };
}

export function buildLesson(
  steps: PlayableLibraryLesson["steps"],
  overrides: Partial<PlayableLibraryLesson> = {},
): PlayableLibraryLesson {
  return {
    canDo: null,
    chapter: null,
    description: "A lesson of the player's preview screens",
    id: crypto.randomUUID(),
    language: "en",
    level: "beginner",
    skills: [],
    steps: steps.map((step, position) => ({ ...step, position })),
    summary: null,
    targetLanguage: null,
    title: "Preview lesson",
    ...overrides,
  };
}

/** Written and spoken checks fail here; use a server adapter to grade them. */
export function localAdapters(
  lesson: PlayableLibraryLesson,
  answers: LessonRunAnswers = [],
): LessonPlayerAdapters {
  return {
    checkStep: ({ answer, stepId }) => {
      const step = lesson.steps.find((item) => item.id === stepId);
      const graded = step ? gradeStepAnswer({ answer, language: lesson.language, step }) : null;

      if (!graded) {
        return Promise.resolve({ status: "failed" as const });
      }

      return Promise.resolve({
        result: {
          checked: graded.checked ?? true,
          ...(graded.readings && { readings: graded.readings }),
          correctAnswer: graded.correctAnswer,
          corrections: [],
          expected: graded.expected,
          feedback: graded.feedback,
          isCorrect: graded.isCorrect,
          keyPoints: null,
          savedMistake: graded.checked !== false && !graded.isCorrect,
          score: graded.score ?? null,
          spelling: null,
        },
        status: "checked" as const,
      });
    },
    completeLesson: () =>
      Promise.resolve({
        completion: {
          brainPower: 10,
          ceremony: null,
          certificates: [],
          correctCount: 1,
          energyDelta: 1,
          finishedChapter: null,
          incorrectCount: 0,
          isFirstCompletion: true,
          onboardingMissions: null,
          planReveal: null,
          reached: NOTHING_REACHED,
          seconds: 60,
          studyBlock: null,
          totalBrainPower: 10,
        },
        status: "completed" as const,
      }),
    startLesson: () => Promise.resolve(startedRun(answers)),
  };
}
