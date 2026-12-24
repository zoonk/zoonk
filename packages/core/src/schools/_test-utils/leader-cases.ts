import { type CapabilityCase } from "./capability-cases";

/** The team that meets, and whoever helps this one child. */
const TALKS_ABOUT = {
  can: ["coordinator", "counselor", "helper", "principal"],
  canElsewhere: ["coordinator", "counselor", "principal"],
} as const;

const SEES_TALKS = ["coordinator", "counselor", "office", "principal"] as const;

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
  endTalk: { ...TALKS_ABOUT, input: ({ personId }) => ({ isOver: true, personId }) },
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
    }),
  },
  sayItHelped: { ...TALKS_ABOUT, input: ({ personId }) => ({ helped: false, personId }) },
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
  seeSchoolDay: {
    can: ["coordinator", "counselor", "office", "principal"],
    canElsewhere: ["coordinator", "counselor", "office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeToTalk: { can: SEES_TALKS, canElsewhere: SEES_TALKS, input: ({ schoolId }) => ({ schoolId }) },
  tickTalk: {
    can: HAS_STUDENTS,
    canElsewhere: ["coordinator", "counselor", "principal"],
    input: ({ personId }) => ({ isDone: true, personId }),
  },
};
