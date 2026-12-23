import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { openYear } from "../places/open-year";
import { LESSON_CASES } from "./lesson-cases";
import { type Persona, type SchoolWorld, type WorldPlace } from "./school-world";

/** Who still reaches it when it's about a class or a child they have nothing to do with. */
export type CapabilityCase = {
  /** Everyone who may, at their own school. Written by hand, never worked out from the roles. */
  can: readonly Persona[];
  /** The same, for another class and child of that school. The same as `can` for what's the school's. */
  canElsewhere: readonly Persona[];
  input: (place: WorldPlace, world: SchoolWorld) => Record<string, unknown>;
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

const CLASS_KEEPERS = ["coordinator", "office", "principal"] as const;
const SCHOOL_READERS = ["coordinator", "counselor", "office", "principal", "townOffice"] as const;
const CLASS_TEACHERS = ["homeroom", "mathTeacher", "substitute"] as const;
const TEACHING = ["coordinator", ...CLASS_TEACHERS, "principal"] as const;
const PRINCIPAL = ["principal"] as const;

const YEAR = openYear({ code: "US-TX", year: 2026 });

const OWN_SHEET = {
  columns: { code: 0, grade: 1, text: 2 },
  rows: [["S1", "6", "Reads a tide table"]],
  subject: "science",
};

/** The same people wherever in the school it is. */
function everywhere(can: readonly Persona[], input: CapabilityCase["input"]): CapabilityCase {
  return { can, canElsewhere: can, input };
}

/** Puts back 7B's math, which nobody teaches, so it's the one that can be taken out. */
function restoreSubject({ home, homeElsewhere }: SchoolWorld) {
  return workInSchool(home.schoolId, ({ db }) =>
    db.classSubject.createMany({
      data: {
        classId: homeElsewhere.classId,
        id: homeElsewhere.classSubjectId,
        subjectKey: "math",
      },
      skipDuplicates: true,
    }),
  );
}

/** The year, its classes, its courses and how the school works. */
const YEAR_CASES: Partial<Record<string, CapabilityCase>> = {
  addClassSubject: everywhere(CLASS_KEEPERS, ({ classId }) => ({ classId, subjectKey: "art" })),
  addSchoolDays: everywhere(CLASS_KEEPERS, ({ yearId }) => ({
    from: "2026-10-05",
    kind: "no-class",
    title: "Storm",
    to: "2026-10-06",
    yearId,
  })),
  addStudentsToClass: everywhere(["office", "principal"], ({ classId }) => ({
    classId,
    gradeKey: "6",
    students: "Ada",
  })),
  bringCurriculum: everywhere(PRINCIPAL, ({ yearId }) => ({
    name: "Our coast",
    sheet: OWN_SHEET,
    yearId,
  })),
  changeClass: everywhere(CLASS_KEEPERS, ({ classId }) => ({ classId, shift: "morning" })),
  changeGrading: everywhere(PRINCIPAL, ({ yearId }) => ({
    change: { attendance: 0.95 },
    grades: ["6"],
    seen: null,
    yearId,
  })),
  closeSchoolYear: everywhere(PRINCIPAL, ({ yearId }) => ({ yearId })),
  dropDraftYear: everywhere(CLASS_KEEPERS, ({ yearId }) => ({ yearId })),
  giveCourseToClass: {
    can: TEACHING,
    canElsewhere: ["coordinator", "principal"],
    input: ({ classId }) => ({ classId, courseId: null, grade: "6", subject: "math" }),
  },
  giveCourseToGrade: everywhere(["coordinator", "principal"], ({ schoolId }) => ({
    courseId: null,
    grade: "6",
    schoolId,
    subject: "math",
  })),
  listClasses: everywhere([...SCHOOL_READERS, ...CLASS_TEACHERS, "helper"], ({ schoolId }) => ({
    schoolId,
  })),
  listCourseGrades: everywhere(TEACHING, ({ schoolId }) => ({ schoolId })),
  listSchoolYears: everywhere(SCHOOL_READERS, ({ schoolId }) => ({ schoolId })),
  listTeachers: everywhere(SCHOOL_READERS, ({ schoolId }) => ({ schoolId })),
  makeClass: everywhere(CLASS_KEEPERS, ({ schoolId }) => ({
    gradeKeys: ["6"],
    name: "6Z",
    schoolId,
  })),
  makeNextYear: everywhere(CLASS_KEEPERS, ({ yearId }, { home, homeElsewhere }) => ({
    groups: [
      { classId: home.classId, gradeKey: "6", to: { classId: homeElsewhere.classId } },
      { classId: homeElsewhere.classId, gradeKey: "7", to: "leaves" },
    ],
    yearId,
  })),
  openSchoolYear: everywhere(CLASS_KEEPERS, ({ yearId }) => ({ yearId })),
  previewGrading: everywhere(SETTINGS_READERS, ({ yearId }) => ({
    change: { attendance: 0.95 },
    grades: ["6"],
    yearId,
  })),
  previewOwnCurriculum: everywhere(SETTINGS_READERS, ({ yearId }) => ({
    sheet: OWN_SHEET,
    yearId,
  })),
  removeClass: everywhere(CLASS_KEEPERS, ({ classId }) => ({ classId })),
  removeClassSubject: {
    ...everywhere(CLASS_KEEPERS, ({ classSubjectId }) => ({ classSubjectId })),
    undo: restoreSubject,
  },
  removeOwnCurriculum: everywhere(PRINCIPAL, ({ yearId }) => ({
    frameworkId: randomUUID(),
    yearId,
  })),
  removeSchoolDays: everywhere(CLASS_KEEPERS, ({ yearId }) => ({
    days: [{ date: "2026-10-05", kind: "no-class", title: "Storm" }],
    yearId,
  })),
  seeClassSetup: {
    can: [...SCHOOL_READERS, ...CLASS_TEACHERS],
    canElsewhere: SCHOOL_READERS,
    input: ({ classId }) => ({ classId }),
  },
  seeCurricula: everywhere(SETTINGS_READERS, ({ yearId }) => ({ yearId })),
  seeGrading: everywhere(SETTINGS_READERS, ({ yearId }) => ({ yearId })),
  seeNewClass: everywhere(SCHOOL_READERS, ({ schoolId }) => ({ schoolId })),
  seeNextYear: everywhere(SCHOOL_READERS, ({ yearId }) => ({ yearId })),
  seeSchoolTools: everywhere(SETTINGS_READERS, ({ schoolId }) => ({ schoolId })),
  seeSchoolYear: everywhere(SCHOOL_READERS, ({ yearId }) => ({ yearId })),
  setClassCurriculum: everywhere(CLASS_KEEPERS, ({ classSubjectId }) => ({
    classSubjectId,
    curriculum: null,
    grade: "6",
  })),
  setClassTeacher: everywhere(CLASS_KEEPERS, ({ classId }, { home, staffId }) => ({
    classId,
    personId: classId === home.classId ? staffId("homeroom") : null,
  })),
  setDayLength: everywhere(CLASS_KEEPERS, ({ yearId }) => ({ minutes: 435, yearId })),
  setHolidayDate: everywhere(CLASS_KEEPERS, ({ yearId }) => ({
    date: "2026-11-11",
    key: "veterans",
    yearId,
  })),
  setSchoolCycle: everywhere(CLASS_KEEPERS, ({ yearId }) => ({
    cycle: { by: "week", weeks: 2 },
    yearId,
  })),
  setSubjectHours: everywhere(CLASS_KEEPERS, ({ classSubjectId }) => ({
    classSubjectId,
    meets: [{ day: 1, ends: "09:50", starts: "09:00" }],
  })),
  setSubjectTeacher: everywhere(CLASS_KEEPERS, ({ classSubjectId }, { home, staffId }) => ({
    classSubjectId,
    personId: classSubjectId === home.classSubjectId ? staffId("mathTeacher") : null,
  })),
  setYearCurriculum: everywhere(PRINCIPAL, ({ yearId }) => ({
    curriculum: null,
    grades: ["6"],
    subject: "art",
    yearId,
  })),
  setYearDates: everywhere(CLASS_KEEPERS, ({ yearId }) => {
    const { ends, starts, terms } = YEAR.ok ? YEAR.rules : { ends: "", starts: "", terms: [] };

    return {
      ends,
      starts,
      terms: terms.map((term) => ({ ends: term.ends, key: term.key, starts: term.starts })),
      yearId,
    };
  }),
  splitYear: everywhere(CLASS_KEEPERS, ({ yearId }) => ({ into: "quarter", yearId })),
  startSchoolYear: everywhere(CLASS_KEEPERS, ({ schoolId }) => ({ schoolId })),
  switchSchoolTool: everywhere(PRINCIPAL, ({ schoolId }) => ({
    on: true,
    schoolId,
    tool: "attendance",
  })),
  takeCourseFromClass: {
    can: TEACHING,
    canElsewhere: ["coordinator", "principal"],
    input: ({ classId }) => ({ classId, courseId: null, grade: "6", subject: "math" }),
  },
  takeCourseFromGrade: everywhere(["coordinator", "principal"], ({ schoolId }) => ({
    courseId: null,
    grade: "6",
    schoolId,
    subject: "math",
  })),
};

/** One for each capability. Without one, the permission test fails. */
export const CAPABILITY_CASES: Partial<Record<string, CapabilityCase>> = {
  ...LESSON_CASES,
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
  ...YEAR_CASES,
};
