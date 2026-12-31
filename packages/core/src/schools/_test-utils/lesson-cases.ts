import { randomUUID } from "node:crypto";
import { lessonPlace } from "../../lesson-player/_test-utils/lesson-place";
import { type CapabilityCase } from "./capability-cases";

const ATTEMPT = randomUUID();

/** A lesson is played by its own student alone. Not a teacher, a parent or the principal. */
const OWN = { can: ["student"], canElsewhere: [] } as const;

export const LESSON_CASES: Partial<Record<string, CapabilityCase>> = {
  answerGivenLesson: {
    ...OWN,
    input: ({ given: { stepId, workId } }) => ({
      answer: { kind: "check", optionId: "likely" },
      attemptId: ATTEMPT,
      durationMs: 4000,
      stepId,
      workId,
    }),
  },
  checkLanguageStart: {
    ...OWN,
    input: ({ classSubjectId, given: { courseId } }) => ({
      answer: null,
      classSubjectId,
      courseId,
    }),
  },
  dismissSpokenLine: { ...OWN, input: ({ given: { workId } }) => ({ attemptId: ATTEMPT, workId }) },
  finishLesson: {
    ...OWN,
    input: ({ given: { lessonId, workId } }) => ({ lessonId, version: 1, workId }),
  },
  keepLessonClock: {
    ...OWN,
    input: ({ given: { workId } }) => ({
      clockId: randomUUID(),
      runId: workId,
      sequence: 1,
      state: "paused",
    }),
  },
  keepLessonPlace: {
    ...OWN,
    input: ({ given: { lessonId, stepId, workId } }) => ({
      lessonId,
      place: lessonPlace(stepId),
      version: 1,
      workId,
    }),
  },
  openNextLesson: {
    ...OWN,
    input: ({ classSubjectId, given: { courseId, lessonId } }) => ({
      classSubjectId,
      courseId,
      lessonId,
    }),
  },
  reviewLanguageWords: {
    ...OWN,
    input: ({ classSubjectId, given: { courseId } }) => ({
      answer: null,
      classSubjectId,
      courseId,
      opener: false,
    }),
  },
  seeAiHelp: { ...OWN, input: ({ given: { workId } }) => ({ workId }) },
  seeGivenLesson: {
    ...OWN,
    input: ({ given: { assignmentId, lessonId } }) => ({ assignmentId, lessonId, version: 1 }),
  },
  seeGivenWork: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seeLessonStart: { ...OWN, input: ({ given: { workId } }) => ({ workId }) },
  seeMyLanguage: {
    ...OWN,
    input: ({ classSubjectId, given: { courseId } }) => ({ classSubjectId, courseId }),
  },
  seeNextLesson: {
    ...OWN,
    input: ({ classSubjectId, given: { courseId } }) => ({ classSubjectId, courseId }),
  },
  startLesson: {
    ...OWN,
    input: ({ given: { assignmentId, lessonId } }) => ({ assignmentId, lessonId, version: 1 }),
  },
};
