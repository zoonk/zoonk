import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

/** The team that meets, and whoever helps this one child. */
const TALKS_ABOUT = {
  can: ["coordinator", "counselor", "helper", "principal"],
  canElsewhere: ["coordinator", "counselor", "principal"],
} as const;

const SEES_TALKS = ["coordinator", "counselor", "office", "principal"] as const;

const SEES_RESULTS = ["coordinator", "principal", "townOffice"] as const;

const HAS_STUDENTS = [
  "coordinator",
  "counselor",
  "helper",
  "homeroom",
  "mathTeacher",
  "principal",
  "substitute",
] as const;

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
  countToTalk: {
    can: SEES_TALKS,
    canElsewhere: SEES_TALKS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  endTalk: { ...TALKS_ABOUT, input: ({ personId }) => ({ nextStep: null, personId }) },
  exportResults: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ schoolId }) => ({ language: "en", measure: null, schoolId, termKey: null }),
  },
  listMySteps: {
    can: HAS_STUDENTS,
    canElsewhere: HAS_STUDENTS,
    input: ({ schoolId }) => ({ schoolId }),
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
  tickTalk: {
    can: HAS_STUDENTS,
    canElsewhere: ["coordinator", "counselor", "principal"],
    input: ({ personId }) => ({ isDone: true, nextStep: "Call home", personId }),
  },
};
