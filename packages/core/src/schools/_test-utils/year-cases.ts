import { randomUUID } from "node:crypto";
import { tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { openYear } from "../places/open-year";
import { type CapabilityCase } from "./capability-cases";
import { type Persona, type SchoolWorld } from "./school-world";

const SETTINGS_READERS = ["finance", "office", "principal", "townOffice"] as const;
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
    db
      .insert(tables.classSubjects)
      .values({
        classId: homeElsewhere.classId,
        id: homeElsewhere.classSubjectId,
        subjectKey: "math",
      })
      .onConflictDoNothing(),
  );
}

/** The year, its classes, its courses and how the school works. */
export const YEAR_CASES: Partial<Record<string, CapabilityCase>> = {
  addClassSubject: everywhere(CLASS_KEEPERS, ({ classId }) => ({ classId, subjectKey: "art" })),
  // Only a university writes its own, and only whoever may is told so.
  addNamedSubject: everywhere(CLASS_KEEPERS, ({ classId }) => ({ classId, name: "Calculus 1" })),
  addSchoolDays: everywhere(CLASS_KEEPERS, ({ yearId }) => ({
    from: "2026-10-05",
    kind: "no-class",
    title: "Storm",
    to: "2026-10-06",
    yearId,
  })),
  addStudentsToClass: everywhere(["office", "principal"], ({ classId }) => ({
    classId,
    students: "Ada",
  })),
  bringCurriculum: everywhere(PRINCIPAL, ({ yearId }) => ({
    name: "Our coast",
    sheet: OWN_SHEET,
    yearId,
  })),
  changeClass: everywhere(CLASS_KEEPERS, ({ classId }) => ({ classId, shift: "morning" })),
  changeGrading: everywhere(PRINCIPAL, ({ yearId }) => ({
    change: { attendance: { decides: true, share: 0.95 } },
    grades: ["6"],
    seen: null,
    yearId,
  })),
  closeSchoolYear: everywhere(PRINCIPAL, ({ yearId }) => ({ yearId })),
  dropDraftYear: everywhere(CLASS_KEEPERS, ({ yearId }) => ({ yearId })),
  giveCourseToClass: {
    can: TEACHING,
    canElsewhere: ["coordinator", "principal"],
    input: ({ classId }) => ({ classId, courseId: randomUUID(), grade: "6" }),
  },
  giveCourseToGrade: everywhere(["coordinator", "principal"], ({ schoolId }) => ({
    courseId: randomUUID(),
    grade: "6",
    schoolId,
  })),
  giveLanguageToClass: {
    can: TEACHING,
    canElsewhere: ["coordinator", "principal"],
    input: ({ classId }) => ({ classId, targetLanguage: "es" }),
  },
  listClassNames: everywhere([...SCHOOL_READERS, ...CLASS_TEACHERS, "helper"], ({ schoolId }) => ({
    schoolId,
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
    change: { attendance: { decides: true, share: 0.95 } },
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
  seeLanguageChoice: {
    can: TEACHING,
    canElsewhere: ["coordinator", "principal"],
    input: ({ classId }) => ({ classId }),
  },
  seeNewClass: everywhere(SCHOOL_READERS, ({ schoolId }) => ({ schoolId })),
  seeNextYear: everywhere(SCHOOL_READERS, ({ yearId }) => ({ yearId })),
  seeSchoolData: everywhere(SETTINGS_READERS, ({ schoolId }) => ({ schoolId })),
  seeSchoolTools: everywhere(SETTINGS_READERS, ({ schoolId }) => ({ schoolId })),
  seeSchoolYear: everywhere(SCHOOL_READERS, ({ yearId }) => ({ yearId })),
  seeTeachingChoices: everywhere(CLASS_KEEPERS, ({ schoolId }) => ({ schoolId })),
  setClassCurriculum: everywhere(CLASS_KEEPERS, ({ classSubjectId }) => ({
    classSubjectId,
    curriculum: null,
    grade: "6",
  })),
  setClassHours: everywhere(CLASS_KEEPERS, ({ classId, classSubjectId }) => ({
    classId,
    hours: [{ classSubjectId, meets: [], was: [] }],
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
  setSubjectTeacher: everywhere(CLASS_KEEPERS, ({ classSubjectId }, { home, staffId }) => ({
    classSubjectId,
    personId: classSubjectId === home.classSubjectId ? staffId("mathTeacher") : null,
  })),
  // At home they get what they have already, so whoever's asked after this finds them where they were.
  setTeaching: everywhere(CLASS_KEEPERS, (place, { home, staffId }) => {
    const { classId, classSubjectId, schoolId } = place.schoolId === home.schoolId ? home : place;

    return { personId: staffId("mathTeacher"), places: [{ classId, classSubjectId }], schoolId };
  }),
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
  switchSchoolTool: everywhere(PRINCIPAL, ({ schoolId }) => ({
    on: true,
    schoolId,
    tool: "attendance",
  })),
  takeCourseFromClass: {
    can: TEACHING,
    canElsewhere: ["coordinator", "principal"],
    input: ({ classId }) => ({ classId, giftId: randomUUID() }),
  },
  takeCourseFromGrade: everywhere(["coordinator", "principal"], ({ schoolId }) => ({
    giftId: randomUUID(),
    schoolId,
  })),
};
