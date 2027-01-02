import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";
import { type SchoolWorld, type WorldPlace } from "./school-world";

/** The team that meets, and whoever helps this one child. */
const TALKS_ABOUT = {
  can: ["coordinator", "counselor", "helper", "principal"],
  canElsewhere: ["coordinator", "counselor", "principal"],
} as const;

const SEES_TALKS = ["coordinator", "counselor", "office", "principal"] as const;

const SEES_RESULTS = ["coordinator", "principal", "townOffice"] as const;

/** Nobody at a school of a town, its principal included, reads the town. */
const OF_THE_TOWN = { can: ["townOffice"], canElsewhere: ["townOffice"] } as const;

/** The town a school is in. One in no town is asked about as if it were one. */
const ofTown = ({ schoolId }: WorldPlace, { home, sibling, townId }: SchoolWorld) => ({
  schoolId: [home.schoolId, sibling.schoolId].includes(schoolId) ? townId : schoolId,
  source: null,
});

const HAS_STUDENTS = [
  "coordinator",
  "counselor",
  "helper",
  "homeroom",
  "mathTeacher",
  "principal",
  "substitute",
] as const;

const WHOLE = ["coordinator", "counselor", "office", "principal"] as const;

const SEES_CLASS = {
  can: ["coordinator", "counselor", "homeroom", "mathTeacher", "office", "principal", "substitute"],
  canElsewhere: WHOLE,
} as const;

const HAS_CLASS = {
  can: [...SEES_CLASS.can, "townOffice"],
  canElsewhere: [...WHOLE, "townOffice"],
} as const;

const ATTENDANCE_OF = {
  by: "class",
  classIds: [],
  from: "2026-09-01",
  gradeKeys: [],
  subjectKeys: [],
  to: "2026-12-01",
};

/** What's about a whole school, for whoever has all of it. */
export const LEADER_CASES: Partial<Record<string, CapabilityCase>> = {
  addToTalk: {
    ...TALKS_ABOUT,
    input: ({ personId }) => ({ personId, words: "Quieter than before" }),
  },
  bringTalkBack: {
    ...TALKS_ABOUT,
    input: ({ personId }) => ({ endedIds: [randomUUID()], personId }),
  },
  changeNoteKinds: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ kinds: [{ isSerious: false, key: "helped" }], schoolId }),
  },
  comeBackTo: {
    ...TALKS_ABOUT,
    input: ({ personId }) => ({ day: "2099-01-05", nextStep: "Find them at lunch", personId }),
  },
  countAttendanceBy: {
    ...SEES_CLASS,
    input: ({ classId, schoolId }) => ({ ...ATTENDANCE_OF, classId, schoolId }),
  },
  countStudentsBy: {
    ...HAS_CLASS,
    input: ({ classId, schoolId }) => ({
      by: "class",
      classId,
      classIds: [],
      gradeKeys: [],
      schoolId,
    }),
  },
  countToTalk: {
    can: SEES_TALKS,
    canElsewhere: SEES_TALKS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  endTalk: { ...TALKS_ABOUT, input: ({ personId }) => ({ nextStep: null, personId }) },
  exportAnswer: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ schoolId }) => ({
      query: {
        by: "whole",
        classIds: [],
        gradeKeys: [],
        kind: "students",
        point: null,
        subjectKeys: [],
        termKey: null,
        topic: null,
        when: null,
      },
      schoolId,
    }),
  },
  exportResults: {
    can: ["principal", "townOffice"],
    canElsewhere: ["principal", "townOffice"],
    input: ({ schoolId }) => ({ schoolId, termKey: null }),
  },
  exportTownResults: {
    ...OF_THE_TOWN,
    input: (place, world) => ({ ...ofTown(place, world), square: null }),
  },
  listMySteps: {
    can: HAS_STUDENTS,
    canElsewhere: HAS_STUDENTS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  listQuestionShares: {
    can: SEES_RESULTS,
    canElsewhere: SEES_RESULTS,
    input: ({ schoolId }) => ({ isTown: false, roundTestId: randomUUID(), schoolId }),
  },
  listTownRows: {
    ...OF_THE_TOWN,
    input: (place, world) => ({ ...ofTown(place, world), square: null }),
  },
  listTownSchools: {
    ...OF_THE_TOWN,
    input: (place, world) => ({ schoolId: ofTown(place, world).schoolId }),
    shows: ({ schoolId }) => schoolId,
  },
  planTalk: {
    ...TALKS_ABOUT,
    input: ({ personId }, { staffId }) => ({
      nextStep: "Call home",
      ownerId: staffId("coordinator"),
      personId,
      replaces: null,
    }),
  },
  remindReader: {
    can: WHOLE,
    canElsewhere: WHOLE,
    input: ({ schoolId }) => ({ deliveryId: randomUUID(), schoolId }),
  },
  sayItHelped: {
    ...TALKS_ABOUT,
    input: ({ personId }) => ({
      helped: false,
      lookAgainOn: "2026-09-08",
      nextStep: "Call home",
      personId,
    }),
  },
  seeAbsenceNotice: { ...TALKS_ABOUT, input: ({ personId }) => ({ personId }) },
  seeComeBacks: {
    can: HAS_STUDENTS,
    canElsewhere: ["coordinator", "counselor", "principal"],
    input: ({ personId }) => ({ personId }),
  },
  seeFamiliesWaiting: {
    can: ["coordinator", "counselor", "office", "principal"],
    canElsewhere: ["coordinator", "counselor", "office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeNoteSettings: {
    can: ["finance", "office", "principal", "townOffice"],
    canElsewhere: ["finance", "office", "principal", "townOffice"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeOwnResults: {
    can: ["coordinator", "mathTeacher", "office", "principal"],
    canElsewhere: ["coordinator", "office", "principal"],
    input: ({ classSubjectId }) => ({ classSubjectId, measure: "marks", termKey: null }),
  },
  seeResultSkills: {
    can: SEES_RESULTS,
    canElsewhere: SEES_RESULTS,
    input: ({ schoolId }) => ({ gradeKey: "6", schoolId, subjectKey: "math", termKey: null }),
  },
  seeResults: {
    can: SEES_RESULTS,
    canElsewhere: SEES_RESULTS,
    input: ({ schoolId }) => ({ measure: null, schoolId, termKey: null }),
  },
  seeSchoolDay: {
    can: ["coordinator", "counselor", "office", "principal"],
    canElsewhere: ["coordinator", "counselor", "office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeStuckStudents: {
    can: ["coordinator", "counselor", "principal"],
    canElsewhere: ["coordinator", "counselor", "principal"],
    input: ({ schoolId }) => ({
      gradeKey: "6",
      schoolId,
      skillId: randomUUID(),
      subjectKey: "math",
      termKey: null,
    }),
  },
  seeToTalk: { can: SEES_TALKS, canElsewhere: SEES_TALKS, input: ({ schoolId }) => ({ schoolId }) },
  seeTownResults: { ...OF_THE_TOWN, input: ofTown },
  seeTownSchool: {
    ...OF_THE_TOWN,
    input: (place, world) => ({
      insideId: place.schoolId,
      schoolId: ofTown(place, world).schoolId,
    }),
  },
  seeTownSquare: {
    ...OF_THE_TOWN,
    input: (place, world) => ({
      ...ofTown(place, world),
      gradeKey: "6",
      insideId: null,
      subjectKey: "math",
    }),
  },
  seeTownUse: {
    ...OF_THE_TOWN,
    input: (place, world) => ({ month: null, schoolId: ofTown(place, world).schoolId }),
  },
  seeTownUseSquare: {
    ...OF_THE_TOWN,
    input: (place, world) => ({
      gradeKey: "6",
      month: "2026-09-01",
      schoolId: ofTown(place, world).schoolId,
      subjectKey: "math",
    }),
  },
  seeUse: {
    can: SEES_RESULTS,
    canElsewhere: SEES_RESULTS,
    input: ({ schoolId }) => ({ month: null, schoolId }),
  },
  seeUseSquare: {
    can: SEES_RESULTS,
    canElsewhere: SEES_RESULTS,
    input: ({ schoolId }) => ({ gradeKey: "6", month: "2026-09-01", schoolId, subjectKey: "math" }),
  },
  tickTalk: {
    can: HAS_STUDENTS,
    canElsewhere: ["coordinator", "counselor", "principal"],
    input: ({ personId }) => ({ isDone: true, nextStep: "Call home", personId }),
  },
};
