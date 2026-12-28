import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const MARKS = ["coordinator", "mathTeacher", "principal"] as const;
/** Every subject at once, which who teaches one of them doesn't have. */
const WHOLE_CLASS = ["coordinator", "homeroom", "principal"] as const;
const LEADS = ["coordinator", "principal"] as const;
const SEES_SETTINGS = ["finance", "office", "principal", "townOffice"] as const;

const BLANK = { is: "blank" } as const;
const ofSubject: CapabilityCase["input"] = ({ classSubjectId }) => ({ classSubjectId });
const ofTerm: CapabilityCase["input"] = ({ classSubjectId }) => ({ classSubjectId, termKey: "1" });
const ofClass: CapabilityCase["input"] = ({ classId }) => ({ classId });

const oneMark: CapabilityCase["input"] = ({ enrollmentId }) => ({
  columnId: randomUUID(),
  enrollmentId,
  typed: { is: "excused" },
  was: BLANK,
});

export const MARKS_CASES: Partial<Record<string, CapabilityCase>> = {
  addMarkColumn: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      source: { is: "homework" },
      termKey: "1",
      title: "Homework",
      weight: 1,
    }),
  },
  addSkillColumns: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      habits: ["Works with others"],
      itemIds: [],
      termKey: "1",
    }),
  },
  askForMissing: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId, enrollmentId }) => ({
      classSubjectId,
      columnId: randomUUID(),
      enrollmentIds: [enrollmentId],
    }),
  },
  changeCalmTime: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ calmTime: "17:00", schoolId }),
  },
  changeClosedMark: {
    can: MARKS,
    canElsewhere: LEADS,
    input: (place, world) => ({
      classSubjectId: place.classSubjectId,
      mark: oneMark(place, world),
      why: "Added up wrong",
    }),
  },
  changeMarkColumn: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      columnId: randomUUID(),
      title: "Quiz",
      weight: 1,
    }),
  },
  closeClassYear: { can: WHOLE_CLASS, canElsewhere: LEADS, input: ofClass },
  closeTerm: { can: MARKS, canElsewhere: LEADS, input: ofTerm },
  decideYear: {
    can: WHOLE_CLASS,
    canElsewhere: LEADS,
    input: ({ classId, enrollmentId }) => ({
      classId,
      decision: "passed",
      enrollmentId,
      present: ["Cora Bell"],
      why: "Went up all year",
    }),
  },
  draftComments: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, enrollmentId: null, termKey: "1" }),
  },
  removeMarkColumn: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, columnId: randomUUID() }),
  },
  saveBroughtResult: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId, enrollmentId }) => ({
      classSubjectId,
      enrollmentId,
      termKey: "1",
      typed: BLANK,
    }),
  },
  saveComment: {
    can: MARKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId, enrollmentId }) => ({
      classSubjectId,
      enrollmentId,
      termKey: "1",
      text: "Compares ratios with ease.",
    }),
  },
  saveMarks: {
    can: MARKS,
    canElsewhere: LEADS,
    input: (place, world) => ({
      classSubjectId: place.classSubjectId,
      marks: [oneMark(place, world)],
    }),
  },
  seeCalmTime: {
    can: SEES_SETTINGS,
    canElsewhere: SEES_SETTINGS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeCouncil: { can: WHOLE_CLASS, canElsewhere: LEADS, input: ofClass },
  seeDiary: {
    can: [...MARKS, "homeroom", "office"],
    canElsewhere: [...LEADS, "office"],
    input: ofClass,
  },
  seeDiaryToPrint: {
    can: [...WHOLE_CLASS, "office"],
    canElsewhere: [...LEADS, "office"],
    input: ofClass,
  },
  seeGrades: { can: [...MARKS, "office"], canElsewhere: [...LEADS, "office"], input: ofSubject },
  seeHasDiary: {
    can: [...MARKS, "homeroom", "office"],
    canElsewhere: [...LEADS, "office"],
    input: ofClass,
  },
  seeOwnTest: {
    can: ["student"],
    canElsewhere: [],
    input: ({ given: { assignmentId }, personId }) => ({ assignmentId, personId }),
  },
  seePapers: {
    can: [...WHOLE_CLASS, "office"],
    canElsewhere: [...LEADS, "office"],
    input: ofClass,
  },
  seeReports: {
    can: [...MARKS, "office"],
    canElsewhere: [...LEADS, "office"],
    input: ({ classSubjectId }) => ({ classSubjectId, termKey: null }),
  },
  seeSharedMarks: {
    can: ["mother", "motherByPhone", "student"],
    canElsewhere: [],
    input: ({ personId }) => ({ personId }),
  },
  seeSkillsToGrade: { can: MARKS, canElsewhere: LEADS, input: ofSubject },
  shareTerm: { can: MARKS, canElsewhere: LEADS, input: ofTerm },
  shareYear: { can: WHOLE_CLASS, canElsewhere: LEADS, input: ofClass },
  takeBackTerm: { can: MARKS, canElsewhere: LEADS, input: ofTerm },
  takeBackYear: { can: WHOLE_CLASS, canElsewhere: LEADS, input: ofClass },
};
