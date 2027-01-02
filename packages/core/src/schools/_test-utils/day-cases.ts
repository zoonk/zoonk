import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

const SCHOOL_TEACHERS = ["coordinator", "office", "principal"] as const;

const TAKES_ATTENDANCE = [...SCHOOL_TEACHERS, "homeroom", "mathTeacher", "substitute"] as const;

const SEES_ATTENDANCE = [...TAKES_ATTENDANCE, "counselor"] as const;

const TEACHES = ["homeroom", "mathTeacher", "substitute"] as const;
/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const TEACHES_MATH = ["mathTeacher", "substitute"] as const;

const LEADS_TEACHING = ["coordinator", "principal"] as const;

const WRITES_NOTES = [...LEADS_TEACHING, ...TEACHES, "counselor", "helper"] as const;

/** What a phone sent after its person left, for whoever looks after the school's people. */
const onLateChange = {
  can: ["office", "principal"],
  canElsewhere: ["office", "principal"],
  input: ({ schoolId }) => ({ id: schoolId, schoolId }),
} as const satisfies CapabilityCase;

/** The teacher's day: a class's attendance, its learning, and what's said about a student. */
export const DAY_CASES: Partial<Record<string, CapabilityCase>> = {
  addBoardPhoto: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH],
    canElsewhere: LEADS_TEACHING,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      day: "2026-09-08",
      photoId: randomUUID(),
      slot: 1,
    }),
  },
  dropLateChange: onLateChange,
  keepLateChange: onLateChange,
  listToday: {
    can: TEACHES,
    canElsewhere: TEACHES,
    input: () => ({}),
    shows: ({ schoolId }) => schoolId,
  },
  moveLanguageStudent: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH],
    canElsewhere: LEADS_TEACHING,
    input: ({ classSubjectId, personId, given: { courseId } }) => ({
      chapterId: null,
      classSubjectId,
      courseId,
      personId,
    }),
  },
  removeBoardPhoto: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH],
    canElsewhere: LEADS_TEACHING,
    input: ({ sessionId }) => ({ name: "board.webp", sessionId }),
  },
  removeNote: {
    can: WRITES_NOTES,
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ personId }) => ({ noteId: personId, personId }),
  },
  saveNote: {
    can: WRITES_NOTES,
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ personId }) => ({
      familySees: true,
      kind: "helped",
      personId,
      words: "Carried the books",
    }),
  },
  sayHowItWent: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH],
    canElsewhere: LEADS_TEACHING,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      day: "2026-09-08",
      note: "Start with the last exercise",
      slot: 1,
      state: "taught",
    }),
  },
  seatNewcomer: {
    can: [...LEADS_TEACHING, ...TEACHES],
    canElsewhere: LEADS_TEACHING,
    input: ({ enrollmentId }) => ({ besideId: null, enrollmentId }),
  },
  seeBoardPhoto: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH, "student"],
    canElsewhere: LEADS_TEACHING,
    input: ({ sessionId }) => ({ name: "board.webp", sessionId }),
  },
  seeBoardPhotos: {
    can: [...LEADS_TEACHING, ...TEACHES],
    canElsewhere: LEADS_TEACHING,
    input: ({ classId }) => ({ classId }),
  },
  seeCertificates: {
    can: [...WRITES_NOTES, "mother", "motherByPhone", "student"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ personId }) => ({ personId }),
  },
  seeClass: {
    can: [...LEADS_TEACHING, ...TEACHES, "counselor", "office", "townOffice"],
    canElsewhere: [...LEADS_TEACHING, "counselor", "office", "townOffice"],
    input: ({ classId }) => ({ classId }),
  },
  seeClassGoal: {
    can: [...LEADS_TEACHING, ...TEACHES, "counselor", "student"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ classId }) => ({ classId }),
  },
  seeClassLearning: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH, "counselor"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ classSubjectId }) => ({ classSubjectId }),
  },
  seeLanguageStudent: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH, "counselor"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ classSubjectId, personId, given: { courseId } }) => ({
      classSubjectId,
      courseId,
      personId,
    }),
  },
  seeLanguageWeeks: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH, "counselor"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ classSubjectId }) => ({ classSubjectId }),
  },
  seeLateChanges: { ...onLateChange, input: ({ schoolId }) => ({ schoolId }) },
  seeNewcomer: {
    can: [...LEADS_TEACHING, ...TEACHES],
    canElsewhere: LEADS_TEACHING,
    input: ({ enrollmentId }) => ({ enrollmentId }),
  },
  seeNotes: {
    can: [...WRITES_NOTES, "mother", "motherByPhone"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ personId }) => ({ personId }),
  },
  seeReportSkill: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH, "counselor", "homeroom"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ classId }) => ({ classId, skillId: randomUUID(), subjectId: null, termKey: null }),
  },
  seeRoll: {
    can: SEES_ATTENDANCE,
    canElsewhere: [...SCHOOL_TEACHERS, "counselor"],
    input: ({ classId }) => ({ classId, day: "2026-09-08" }),
  },
  seeStudentDays: {
    can: [...SEES_ATTENDANCE, "helper", "mother", "motherByPhone"],
    canElsewhere: [...SCHOOL_TEACHERS, "counselor"],
    input: ({ personId }) => ({ personId }),
  },
  seeStudentFamily: {
    can: [...LEADS_TEACHING, "counselor", "helper", "homeroom", "mathTeacher", "office"],
    canElsewhere: [...LEADS_TEACHING, "counselor", "office"],
    input: ({ personId }) => ({ personId }),
  },
  seeStudentLearning: {
    can: WRITES_NOTES,
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ personId }) => ({ personId }),
  },
  setWeeklyMinutes: {
    can: [...LEADS_TEACHING, ...TEACHES_MATH],
    canElsewhere: LEADS_TEACHING,
    input: ({ classSubjectId }) => ({ classSubjectId, enrollmentIds: [], minutes: 20 }),
  },
  takeAttendance: {
    can: TAKES_ATTENDANCE,
    canElsewhere: SCHOOL_TEACHERS,
    // Refused, since each of them names the same teacher: only someone who got in hears it.
    input: ({ classId, enrollmentId }, { staffId }) => ({
      by: staffId("homeroom"),
      classId,
      classSubjectId: null,
      day: "2026-09-08",
      marks: [{ code: "excused", enrollmentId }],
      seen: { marks: [], revision: 0, students: [enrollmentId] },
      slot: 1,
      takenAt: "2026-09-08T13:00:00.000Z",
    }),
  },
};
