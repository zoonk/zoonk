import { type CapabilityCase } from "./capability-cases";

/** What's about a whole school, for whoever has all of it. */
export const LEADER_CASES: Partial<Record<string, CapabilityCase>> = {
  seeSchoolDay: {
    can: ["coordinator", "counselor", "office", "principal"],
    canElsewhere: ["coordinator", "counselor", "office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
};
