import { prisma } from "@zoonk/db";
import { LESSON_CASES } from "./lesson-cases";
import { type Persona, type SchoolWorld, type WorldPlace } from "./school-world";
import { WORK_CASES } from "./work-cases";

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

const SCHOOL_TEACHERS = ["coordinator", "office", "principal"] as const;

const TAKES_ATTENDANCE = [...SCHOOL_TEACHERS, "homeroom", "mathTeacher", "substitute"] as const;

const SEES_ATTENDANCE = [...TAKES_ATTENDANCE, "counselor"] as const;

const TEACHES = ["homeroom", "mathTeacher", "substitute"] as const;

const LEADS_TEACHING = ["coordinator", "principal"] as const;

const WRITES_NOTES = [...LEADS_TEACHING, ...TEACHES, "counselor", "helper"] as const;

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
  ...WORK_CASES,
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
  listToday: {
    can: TEACHES,
    canElsewhere: TEACHES,
    input: () => ({}),
    shows: ({ schoolId }) => schoolId,
  },
  removeNote: {
    can: WRITES_NOTES,
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ personId }) => ({ noteId: personId, personId }),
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
    can: [...LEADS_TEACHING, ...TEACHES],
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
  seeClass: {
    can: [...LEADS_TEACHING, ...TEACHES, "counselor", "office", "townOffice"],
    canElsewhere: [...LEADS_TEACHING, "counselor", "office", "townOffice"],
    input: ({ classId }) => ({ classId }),
  },
  seeClassLearning: {
    can: [...LEADS_TEACHING, ...TEACHES, "counselor"],
    canElsewhere: [...LEADS_TEACHING, "counselor"],
    input: ({ classSubjectId }) => ({ classSubjectId }),
  },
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
  seeRoll: {
    can: SEES_ATTENDANCE,
    canElsewhere: [...SCHOOL_TEACHERS, "counselor"],
    input: ({ classId }) => ({ classId, day: "2026-09-08" }),
  },
  seeSchoolLook: {
    can: SETTINGS_READERS,
    canElsewhere: SETTINGS_READERS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeStudent: {
    can: [...WRITES_NOTES, "office", "townOffice"],
    canElsewhere: [...LEADS_TEACHING, "counselor", "office", "townOffice"],
    input: ({ personId }) => ({ personId }),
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
      seen: { marks: [], revision: 0 },
      slot: 1,
    }),
  },
};
