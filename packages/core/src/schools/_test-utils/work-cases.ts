import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";
import { type Persona } from "./school-world";

/** A student's own, and nobody else's: not a teacher, a parent or the principal. */
const OWN = { can: ["student"], canElsewhere: [] } as const;

/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const GIVES = ["coordinator", "mathTeacher", "principal"] as const;
const SEES_WORK = [...GIVES, "substitute"] as const;
const LEADS = ["coordinator", "principal"] as const;
const SEES_SETTINGS = ["finance", "office", "principal", "townOffice"] as const;

/** Whom the test world's school named to answer: its principal and its counselor. */
const ANSWERS = ["counselor", "principal"] as const satisfies readonly Persona[];

/** Work given, done and checked. Most are asked about the world's lesson, which refuses what isn't for one. */
export const WORK_CASES: Partial<Record<string, CapabilityCase>> = {
  addWorkFile: {
    ...OWN,
    input: ({ given: { assignmentId } }) => ({ assignmentId, ending: "webp" }),
  },
  answerPractice: {
    ...OWN,
    input: ({ given: { workId } }) => ({
      answer: { selectedIndex: 0 },
      durationMs: 4000,
      questionId: randomUUID(),
      submissionId: randomUUID(),
      workId,
    }),
  },
  askForPerson: { ...OWN, input: ({ personId }) => ({ personId }) },
  changeAiSettings: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ change: { grades: ["6"], help: "off" }, schoolId }),
  },
  changeDueDay: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ given: { assignmentId } }) => ({ assignmentId, dueOn: null }),
  },
  changeHelpers: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }, { staffId }) => ({
      helpers: [
        { personId: staffId("counselor"), place: "Room 12" },
        { personId: staffId("principal"), place: "" },
      ],
      minutes: 10,
      schoolId,
    }),
  },
  checkAnswer: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ given: { workId } }) => ({
      answerId: randomUUID(),
      verdict: "right",
      words: "",
      workId,
    }),
  },
  checkWork: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ given: { workId } }) => ({ result: "done", words: "", workId }),
  },
  countAsks: { can: ANSWERS, canElsewhere: ANSWERS, input: ({ schoolId }) => ({ schoolId }) },
  exportClassReport: {
    can: [...GIVES, "homeroom"],
    canElsewhere: LEADS,
    input: ({ classId }) => ({ classId, subjectId: null, termKey: "q1" }),
  },
  finishPractice: { ...OWN, input: ({ given: { workId } }) => ({ workId }) },
  giveWork: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ classSubjectId, enrollmentId }) => ({
      classSubjectId,
      dueOn: null,
      enrollmentIds: [enrollmentId],
      work: { accepts: ["photo"], kind: "file", prompt: "Draw both plants.", title: "Two plants" },
    }),
  },
  goToStudent: { can: ANSWERS, canElsewhere: ANSWERS, input: ({ personId }) => ({ personId }) },
  handIn: {
    ...OWN,
    input: ({ given: { assignmentId } }) => ({ assignmentId, over: [""], text: "Done" }),
  },
  handInFor: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ enrollmentId, given: { assignmentId } }) => ({
      assignmentId,
      ending: null,
      enrollmentId,
    }),
  },
  keepDraft: {
    ...OWN,
    input: ({ given: { assignmentId } }) => ({ assignmentId, over: [""], text: "So far" }),
  },
  letGoAhead: {
    can: [...GIVES, "substitute"],
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, mayGoAhead: false }),
  },
  listMyWork: {
    can: ["student"],
    canElsewhere: [],
    input: () => ({}),
    shows: ({ classSubjectId }) => classSubjectId,
  },
  pickBuddy: {
    ...OWN,
    input: ({ personId }) => ({ buddy: { kind: "otto", name: null }, personId }),
  },
  removeWorkFile: {
    ...OWN,
    input: ({ given: { assignmentId } }) => ({ assignmentId, name: "photo.webp" }),
  },
  sayWeTalked: {
    can: ANSWERS,
    canElsewhere: ANSWERS,
    input: ({ personId }) => ({ askIds: [randomUUID()], personId, talked: true }),
  },
  seeAiSettings: {
    can: SEES_SETTINGS,
    canElsewhere: SEES_SETTINGS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeAsks: { can: ANSWERS, canElsewhere: ANSWERS, input: ({ schoolId }) => ({ schoolId }) },
  seeAssignment: {
    can: SEES_WORK,
    canElsewhere: LEADS,
    input: ({ given: { assignmentId } }) => ({ assignmentId }),
  },
  seeClassReport: {
    can: [...SEES_WORK, "homeroom"],
    canElsewhere: LEADS,
    input: ({ classId }) => ({ classId, subjectId: null, termKey: null }),
  },
  seeClassWork: {
    can: [...SEES_WORK, "homeroom"],
    canElsewhere: LEADS,
    input: ({ classId }) => ({ classId }),
  },
  seeHandIn: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seeHelperSettings: {
    can: SEES_SETTINGS,
    canElsewhere: SEES_SETTINGS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeOwnReply: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seePractice: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seePracticeQuestions: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, itemIds: [randomUUID()] }),
  },
  seeTalk: { ...OWN, input: ({ personId }) => ({ personId }) },
  seeToCheck: {
    can: SEES_WORK,
    canElsewhere: LEADS,
    input: ({ given: { assignmentId } }) => ({ assignmentId }),
  },
  seeToGive: {
    can: SEES_WORK,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId }),
  },
  seeWorkFile: {
    // A family hears of no file but a check of early writing its teacher showed.
    can: [...SEES_WORK, "mother", "motherByPhone", "student"],
    canElsewhere: LEADS,
    input: ({ given: { workId } }) => ({ name: "photo.webp", workId }),
  },
  startPractice: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  switchSigning: {
    ...OWN,
    input: ({ classSubjectId, personId }) => ({ classSubjectId, isOn: false, personId }),
  },
  takeBackHandIn: { ...OWN, input: ({ given: { workId } }) => ({ workId }) },
  takeBackWork: {
    can: GIVES,
    canElsewhere: LEADS,
    // Refused, since its student opened it: only someone who got in hears that.
    input: ({ given: { assignmentId } }) => ({ assignmentId }),
  },
  takeCertificate: {
    ...OWN,
    input: ({ classSubjectId }) => ({ classSubjectId, courseId: randomUUID() }),
  },
};
