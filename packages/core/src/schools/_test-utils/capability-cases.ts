import { randomUUID } from "node:crypto";
import { AGREEMENT_VERSION } from "../schools/agreement-version";
import { ADMISSION_CASES } from "./admission-cases";
import { DAY_CASES } from "./day-cases";
import { FAMILY_CASES } from "./family-cases";
import { GETTING_IN_CASES } from "./getting-in-cases";
import { LEADER_CASES } from "./leader-cases";
import { LESSON_CASES } from "./lesson-cases";
import { MARKS_CASES } from "./marks-cases";
import { PATH_CASES } from "./path-cases";
import { ROOM_CASES } from "./room-cases";
import { ROUND_CASES } from "./round-cases";
import { type Persona, type SchoolWorld, type WorldPlace } from "./school-world";
import { TEACHING_CASES } from "./teaching-cases";
import { TEST_CASES } from "./test-cases";
import { TOWN_CASES } from "./town-cases";
import { TRAINING_CASES } from "./training-cases";
import { WORK_CASES } from "./work-cases";
import { WRITING_CASES } from "./writing-cases";
import { YEAR_CASES } from "./year-cases";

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

const HEALTH_WRITERS = ["office", "principal"] as const;
const PEOPLE_WRITERS = ["office", "principal"] as const;

/** Whoever works at the school itself and sees its people. */
const STAFF_HERE = [
  "coordinator",
  "counselor",
  "helper",
  "homeroom",
  "mathTeacher",
  "office",
  "principal",
  "substitute",
] as const;

const PEOPLE_READERS = [...STAFF_HERE, "townOffice"] as const;

const SCHOOL_WIDE = ["coordinator", "counselor", "office", "principal"] as const;

/** Changes to one person's record, by whoever keeps the school's. */
const onPerson = {
  can: PEOPLE_WRITERS,
  canElsewhere: PEOPLE_WRITERS,
  input: ({ personId }: WorldPlace) => ({ personId }),
};

const custody = { getsMessages: true, mayPickUp: false, maySee: true, relation: "mother" };

/** A list on its way in, for whoever may bring people. What isn't there is only said to them. */
const onImport = {
  can: PEOPLE_WRITERS,
  canElsewhere: PEOPLE_WRITERS,
  input: ({ schoolId }: WorldPlace) => ({ importId: randomUUID(), schoolId }),
};

/** One for each capability. Without one, the permission test fails. */
export const CAPABILITY_CASES: Partial<Record<string, CapabilityCase>> = {
  acceptAgreement: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({
      acceptedAs: "Principal",
      name: "Paula Nadar",
      schoolId,
      version: AGREEMENT_VERSION,
    }),
  },
  addContact: { ...onPerson, input: ({ personId }) => ({ address: "home@example.com", personId }) },
  addGuardian: {
    ...onPerson,
    input: ({ personId }) => ({ ...custody, adult: { givenName: "Rosa" }, personId }),
  },
  ...ADMISSION_CASES,
  ...DAY_CASES,
  ...FAMILY_CASES,
  ...LESSON_CASES,
  ...GETTING_IN_CASES,
  ...LEADER_CASES,
  ...MARKS_CASES,
  ...PATH_CASES,
  ...ROOM_CASES,
  ...ROUND_CASES,
  ...TEACHING_CASES,
  ...TEST_CASES,
  ...TOWN_CASES,
  ...TRAINING_CASES,
  ...WORK_CASES,
  ...WRITING_CASES,
  addStudent: {
    can: PEOPLE_WRITERS,
    canElsewhere: PEOPLE_WRITERS,
    input: ({ classId, schoolId }) => ({
      classId,
      facts: { givenName: "Jun" },
      schoolId,
      startsOn: "2026-09-16",
    }),
  },
  answerImport: {
    ...onImport,
    input: ({ schoolId }) => ({ answers: {}, importId: randomUUID(), schoolId }),
  },
  askToCorrectAlert: {
    can: ["mother", "motherByPhone"],
    canElsewhere: [],
    input: ({ personId }) => ({ personId, words: "It's sesame, not peanuts" }),
  },
  changeCustody: {
    ...onPerson,
    input: ({ personId }) => ({ adultId: randomUUID(), change: { maySee: false }, personId }),
  },
  changePerson: {
    ...onPerson,
    input: ({ personId }) => ({ facts: { givenName: "Ava" }, personId }),
  },
  changePlan: {
    can: ["finance", "principal"],
    canElsewhere: ["finance", "principal"],
    input: ({ schoolId }) => ({ schoolId, what: "stop" }),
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
  changeSchoolStart: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ schoolId, town: "Alder" }),
  },
  changeStudentGrade: {
    ...onPerson,
    input: ({ enrollmentId }) => ({ enrollmentId, gradeKey: "6", was: "6" }),
  },
  fillImport: {
    ...onImport,
    input: ({ schoolId }) => ({
      chosen: {},
      importId: randomUUID(),
      leftOut: [],
      schoolId,
      sheets: [],
    }),
  },
  findPeople: {
    can: PEOPLE_READERS,
    canElsewhere: PEOPLE_READERS,
    // A child few of them have, so a leak would name one.
    input: ({ schoolId }, { others }) => ({ schoolId, typed: others.elsewhere.name[0] ?? "a" }),
  },
  joinPeople: { ...onPerson, input: ({ personId }) => ({ otherId: randomUUID(), personId }) },
  leaveSchool: {
    ...onPerson,
    // Before they came, so nobody's leaving changes who the next person finds.
    input: ({ personId }) => ({ lastDay: "2001-01-01", personId }),
  },
  listPeople: {
    can: PEOPLE_READERS,
    canElsewhere: PEOPLE_READERS,
    input: ({ schoolId }) => ({ kind: "students", schoolId }),
  },
  moveStudent: {
    ...onPerson,
    input: ({ classId, personId }) => ({ classId, from: "2026-10-05", personId }),
  },
  openFirstYear: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  removeGuardian: { ...onPerson, input: ({ personId }) => ({ adultId: randomUUID(), personId }) },
  removeHealthNote: {
    can: HEALTH_WRITERS,
    canElsewhere: HEALTH_WRITERS,
    input: ({ personId }) => ({ noteId: randomUUID(), personId }),
  },
  saveHealthNote: {
    can: HEALTH_WRITERS,
    canElsewhere: HEALTH_WRITERS,
    input: ({ personId }) => ({
      isAlert: true,
      kind: "allergy",
      personId,
      words: "Peanuts. EpiPen in the office",
    }),
  },
  saveHomeAddress: { ...onPerson, input: ({ personId }) => ({ address: "12 Elm St", personId }) },
  saveImport: onImport,
  saveStudentEmails: {
    ...onPerson,
    input: ({ personId }) => ({ emails: `${personId}@example.com`, personId }),
  },
  seeAgreement: {
    can: SETTINGS_READERS,
    canElsewhere: SETTINGS_READERS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeClassChoices: {
    can: PEOPLE_WRITERS,
    canElsewhere: PEOPLE_WRITERS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeContacts: {
    can: [...SCHOOL_WIDE, "helper", "homeroom", "mathTeacher"],
    canElsewhere: SCHOOL_WIDE,
    input: ({ personId }) => ({ personId }),
  },
  seeContract: {
    can: ["finance", "principal"],
    canElsewhere: ["finance", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeCustody: onPerson,
  seeFirstDay: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeHealth: {
    can: [...SCHOOL_WIDE, "helper"],
    canElsewhere: SCHOOL_WIDE,
    input: ({ personId }) => ({ personId }),
  },
  seeImport: onImport,
  seeLastImport: {
    can: PEOPLE_WRITERS,
    canElsewhere: PEOPLE_WRITERS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seePerson: {
    can: PEOPLE_READERS,
    canElsewhere: [...SCHOOL_WIDE, "townOffice"],
    input: ({ personId }) => ({ personId }),
  },
  seeSchoolLook: {
    can: SETTINGS_READERS,
    canElsewhere: SETTINGS_READERS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeWhoBrings: {
    can: STAFF_HERE,
    canElsewhere: STAFF_HERE,
    input: ({ schoolId }) => ({ schoolId }),
  },
  ...YEAR_CASES,
  seeSchoolStart: {
    can: SETTINGS_READERS,
    canElsewhere: SETTINGS_READERS,
    input: ({ schoolId }) => ({ schoolId }),
  },
  settleAskedAlert: {
    can: HEALTH_WRITERS,
    canElsewhere: HEALTH_WRITERS,
    input: ({ personId }) => ({ personId, requestId: randomUUID() }),
  },
  splitPeople: { ...onPerson, input: ({ personId }) => ({ otherId: randomUUID(), personId }) },
  startImport: { ...onImport, input: ({ schoolId }) => ({ fileName: "people.xlsx", schoolId }) },
  stopContact: { ...onPerson, input: ({ personId }) => ({ contactId: randomUUID(), personId }) },
  undoEnrollmentChange: {
    ...onPerson,
    input: ({ personId }) => ({ changeId: randomUUID(), personId }),
  },
  undoImport: onImport,
};
