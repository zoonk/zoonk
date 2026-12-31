import { randomUUID } from "node:crypto";
import { ADMISSION_VERSIONS } from "../alone/admission-version";
import { type CapabilityCase } from "./capability-cases";
import { type WorldPlace } from "./school-world";

/** Whoever may change a school's settings is told it's not for a school. A teacher alone has their own test. */
const inSettings = {
  can: ["principal"],
  canElsewhere: ["principal"],
  input: ({ schoolId }: WorldPlace) => ({ schoolId }),
} as const satisfies CapabilityCase;

export const ADMISSION_CASES: Partial<Record<string, CapabilityCase>> = {
  agreeToLetStudentsIn: {
    ...inSettings,
    input: ({ schoolId }) => ({
      name: "Paula Nadar",
      schoolId,
      version: ADMISSION_VERSIONS.students,
    }),
  },
  askAnotherColleague: inSettings,
  keepSchoolEmail: {
    ...inSettings,
    input: ({ schoolId }) => ({ email: "paula@riverside.example", schoolId }),
  },
  nameColleague: {
    ...inSettings,
    input: ({ schoolId }) => ({ email: "rita@riverside.example", name: "Rita Bloom", schoolId }),
  },
  sayWhereYouTeach: {
    ...inSettings,
    input: ({ schoolId }) => ({
      place: { from: "list", officialSchoolId: randomUUID() },
      schoolId,
    }),
  },
  seeAdmission: inSettings,
  // Only the people a school named to answer have it, and nobody here is a teacher's colleague.
  stopAnswering: { can: [], canElsewhere: [], input: ({ schoolId }) => ({ schoolId }) },
  writeColleagueAgain: inSettings,
};
