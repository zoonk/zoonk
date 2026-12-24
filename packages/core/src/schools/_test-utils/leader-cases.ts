import { type CapabilityCase } from "./capability-cases";

/** What's about a whole school, for whoever has all of it. */
export const LEADER_CASES: Partial<Record<string, CapabilityCase>> = {
  changeNoteKinds: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ kinds: [{ isSerious: false, key: "helped" }], schoolId }),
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
  seeSchoolDay: {
    can: ["coordinator", "counselor", "office", "principal"],
    canElsewhere: ["coordinator", "counselor", "office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
};
