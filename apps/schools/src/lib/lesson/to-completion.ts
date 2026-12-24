import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";

/**
 * What the shared player reads at a lesson's end. A school rewards nothing, so everything Zoonk would
 * celebrate is empty and its own end screen shows what was done.
 */
export function toCompletion({ right, waiting, wrong }: FinishedLesson): LibraryLessonCompletion {
  return {
    brainPower: 0,
    ceremony: null,
    certificates: [],
    correctCount: right,
    energyDelta: 0,
    finishedChapter: null,
    incorrectCount: wrong + waiting,
    isFirstCompletion: true,
    onboardingMissions: null,
    planReveal: null,
    reached: { energy: null, level: null },
    seconds: 0,
    studyBlock: null,
    totalBrainPower: 0,
  };
}
