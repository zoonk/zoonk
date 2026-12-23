import { prisma } from "@zoonk/db";
import { GETTING_IN_CASES } from "./getting-in-cases";
import { LESSON_CASES } from "./lesson-cases";
import { type Persona, type SchoolWorld, type WorldPlace } from "./school-world";

/** Who still reaches it when it's about a class or a child they have nothing to do with. */
export type CapabilityCase = {
  /** Everyone who may, at their own school. Written by hand, never worked out from the roles. */
  can: readonly Persona[];
  /** The same, for another class and child of that school. The same as `can` for what's the school's. */
  canElsewhere: readonly Persona[];
  input: (place: WorldPlace, world: SchoolWorld) => Record<string, unknown>;
  /** For a list of every school someone is in, which answers anybody: what says this place is in it. */
  shows?: (place: WorldPlace) => string;
  /** Puts back what the change did, when the next person's try needs it as it was. */
  undo?: (world: SchoolWorld) => Promise<unknown>;
};

const SETTINGS_READERS = ["finance", "office", "principal", "townOffice"] as const;

const WITH_CHILDREN = [
  "coordinator",
  "counselor",
  "helper",
  "homeroom",
  "mathTeacher",
  "mother",
  "motherByPhone",
  "office",
  "principal",
  "substitute",
  "townOffice",
] as const;

const HEALTH_WRITERS = ["office", "principal"] as const;

function rejoin({ home, townId }: SchoolWorld) {
  return prisma.school.update({
    data: { askedParentBy: null, askedParentId: null, parentId: townId },
    where: { id: home.schoolId },
  });
}

/** One for each capability. Without one, the permission test fails. */
export const CAPABILITY_CASES: Partial<Record<string, CapabilityCase>> = {
  ...LESSON_CASES,
  ...GETTING_IN_CASES,
  addSchoolToNetwork: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }, { stranger }) => ({ networkId: schoolId, schoolId: stranger.schoolId }),
  },
  askToCorrectAlert: {
    can: ["mother", "motherByPhone"],
    canElsewhere: [],
    input: ({ personId }) => ({ personId, words: "It's sesame, not peanuts" }),
  },
  changeSchoolCrest: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ crest: null, schoolId }),
  },
  changeSchoolLook: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ color: "#1a6b4f", name: "Riverside Middle School", schoolId }),
  },
  joinNetwork: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }, { townId }) => ({ networkId: townId, schoolId }),
  },
  leaveNetwork: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ schoolId }),
    undo: rejoin,
  },
  listAlerts: {
    can: WITH_CHILDREN,
    canElsewhere: WITH_CHILDREN,
    input: ({ schoolId }) => ({ schoolId }),
  },
  removeSchoolFromNetwork: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }, { stranger }) => ({ networkId: schoolId, schoolId: stranger.schoolId }),
  },
  saveHealthNote: {
    can: HEALTH_WRITERS,
    canElsewhere: HEALTH_WRITERS,
    input: ({ personId }) => ({
      isAlert: true,
      kind: "allergy",
      personId,
      words: "Peanuts. The pen is in the office",
    }),
  },
  seeSchoolLook: {
    can: SETTINGS_READERS,
    canElsewhere: SETTINGS_READERS,
    input: ({ schoolId }) => ({ schoolId }),
  },
};
