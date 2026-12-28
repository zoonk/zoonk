import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";
import { getOwnTestId } from "./own-work";

const OWN = { can: ["student"], canElsewhere: [] } as const;
const LEADS = ["coordinator", "principal"] as const;
/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const GIVES = [...LEADS, "mathTeacher"] as const;
const SEES_WORK = [...GIVES, "substitute"] as const;

/** Whoever gave it, and neither a colleague of the same class nor who leads the school. */
const GAVE_IT = { can: ["mathTeacher"], canElsewhere: [] } as const;

const MAKES = { can: GIVES, canElsewhere: LEADS } as const;
const SEES = { can: SEES_WORK, canElsewhere: LEADS } as const;

/** Tests. Most are asked about the world's lesson, which refuses what's only for a test. */
export const TEST_CASES: Partial<Record<string, CapabilityCase>> = {
  answerTest: {
    ...OWN,
    input: ({ given: { workId } }) => ({
      answer: { selectedIndex: 0 },
      at: "2026-09-08T15:00:00Z",
      durationMs: 4000,
      questionId: randomUUID(),
      submissionId: randomUUID(),
      workId,
    }),
  },
  askForQuestion: {
    ...MAKES,
    input: ({ given: { assignmentId } }) => ({ assignmentId, skillId: randomUUID() }),
  },
  beatTest: { ...OWN, input: ({ given: { workId } }) => ({ workId }) },
  changeTest: {
    ...MAKES,
    input: ({ given: { assignmentId } }) => ({
      assignmentId,
      change: { kind: "way", way: "cards" },
    }),
  },
  changeTestDay: {
    ...MAKES,
    input: ({ given: { assignmentId } }) => ({ assignmentId, day: null }),
  },
  countLateTest: {
    ...MAKES,
    input: ({ enrollmentId, given: { assignmentId } }) => ({ assignmentId, enrollmentId }),
  },
  draftFirstTest: {
    ...MAKES,
    input: ({ classSubjectId, enrollmentId }) => ({ classSubjectId, enrollmentId, title: "Ana" }),
  },
  draftTest: {
    ...MAKES,
    input: ({ classSubjectId }) => ({ asks: [], classSubjectId, isFirst: false, title: "Ratios" }),
  },
  dropTest: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  endTest: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  fixKey: {
    ...MAKES,
    input: ({ given: { assignmentId } }) => ({ assignmentId, questionId: randomUUID(), right: 0 }),
  },
  giveMoreTime: {
    ...MAKES,
    input: ({ enrollmentId, given: { assignmentId } }) => ({
      assignmentId,
      enrollmentId,
      minutes: 5,
    }),
  },
  giveTest: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId, when: null }) },
  handInTest: { ...OWN, input: ({ given: { workId } }) => ({ workId }) },
  keepTestOpen: {
    ...MAKES,
    input: ({ given: { assignmentId } }) => ({ assignmentId, day: "2030-01-01", ends: null }),
  },
  listClassTests: { ...SEES, input: () => ({}), shows: getOwnTestId },
  listOwnTests: { ...GAVE_IT, input: () => ({}), shows: getOwnTestId },
  listTestsByNumber: {
    can: [...SEES_WORK, "homeroom"],
    canElsewhere: [...SEES_WORK, "homeroom"],
    input: ({ schoolId }) => ({ number: 1, schoolId }),
  },
  rereadSheet: {
    ...MAKES,
    input: ({ enrollmentId, given: { assignmentId } }) => ({
      assignmentId,
      choice: 0,
      enrollmentId,
      questionId: randomUUID(),
    }),
  },
  saveSheet: {
    ...MAKES,
    input: ({ enrollmentId, given: { assignmentId } }) => ({
      answers: [],
      assignmentId,
      at: "2026-09-08T15:00:00Z",
      by: randomUUID(),
      enrollmentId,
      sheet: 1,
    }),
  },
  seeCardTest: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seePile: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seeStudentTest: {
    ...SEES,
    input: ({ enrollmentId, given: { assignmentId } }) => ({ assignmentId, enrollmentId }),
  },
  seeTest: { ...SEES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seeTestPaper: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seeTestToCopy: {
    ...GAVE_IT,
    input: (place) => ({ assignmentId: getOwnTestId(place) }),
    shows: ({ schoolId }) => schoolId,
  },
  seeTestToTake: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  shareTest: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  startTest: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  swapSheets: {
    ...MAKES,
    input: ({ enrollmentId, given: { assignmentId } }) => ({
      assignmentId,
      fromId: enrollmentId,
      toId: randomUUID(),
    }),
  },
  takeBackTest: { ...MAKES, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  tellOffice: {
    ...MAKES,
    input: ({ given: { assignmentId } }) => ({ assignmentId, questionId: randomUUID(), right: 0 }),
  },
};
