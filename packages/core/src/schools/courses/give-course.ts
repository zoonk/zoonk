import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readSchoolCourse } from "../../courses/school-courses";
import { type SchoolActor, defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type SubjectGrades, subjectGradesSchema } from "../classes/class-shape";
import { openRole } from "../classes/teachers";
import { oweSchoolWork } from "../due/school-due";
import { pickCurrentYear } from "../years/current-year";
import { readYear } from "../years/saved-year";
import {
  type GivenCourse,
  type SchoolCourse,
  fitsGrade,
  givenCourseSchema,
  toGivenSubject,
} from "./given-course";

function loadCourse({ courseId }: { courseId: string | null }): Promise<SchoolCourse> {
  return courseId ? readSchoolCourse(courseId) : Promise.resolve(null);
}

/** What one grade of a subject holds, with everything else it had. */
function changeGrade({
  given,
  grade,
  grades,
}: {
  given: Pick<SubjectGrades[number], "course" | "wantsCourse">;
  grade: string;
  grades: SubjectGrades;
}): SubjectGrades {
  const curriculum = grades.find((one) => one.grade === grade)?.curriculum;
  const others = grades.filter((one) => one.grade !== grade);
  return [...others, { ...given, ...(curriculum && { curriculum }), grade }];
}

async function giveToClasses({
  classIds,
  db,
  given,
  now,
}: {
  classIds: string[];
  db: SchoolsDb;
  given: GivenCourse;
  now: Date;
}): Promise<void> {
  const subjectKey = toGivenSubject(given);

  await db.classSubject.createMany({
    data: classIds.map((classId) => ({ classId, subjectKey })),
    skipDuplicates: true,
  });

  const subjects = await db.classSubject.findMany({
    select: { grades: true, id: true },
    where: { classId: { in: classIds }, subjectKey },
  });

  // One transaction has one connection, so these take turns.
  await subjects.reduce(async (earlier, { grades, id }) => {
    await earlier;

    await db.classSubject.update({
      data: {
        grades: changeGrade({
          given: given.courseId ? { course: given.courseId } : { wantsCourse: true },
          grade: given.grade,
          grades: subjectGradesSchema.parse(grades),
        }),
      },
      where: { id },
    });

    if (!given.courseId) {
      await oweSchoolWork(db, { dueAt: now, kind: "writeCourse", rowId: id });
    }
  }, Promise.resolve());
}

async function takeFromClasses({
  classIds,
  db,
  given,
}: {
  classIds: string[];
  db: SchoolsDb;
  given: GivenCourse;
}): Promise<void> {
  const subjects = await db.classSubject.findMany({
    select: {
      _count: {
        select: { assignments: true, columns: true, results: true, rolls: true, sessions: true },
      },
      grades: true,
      id: true,
    },
    where: { classId: { in: classIds }, subjectKey: toGivenSubject(given) },
  });

  await subjects.reduce(async (earlier, { _count, grades, id }) => {
    await earlier;

    const left = changeGrade({
      given: {},
      grade: given.grade,
      grades: subjectGradesSchema.parse(grades),
    });

    // One row is owed for the whole subject, so it stays while another grade waits for its course.
    if (!left.some(({ wantsCourse }) => wantsCourse)) {
      await db.schoolDue.deleteMany({ where: { kind: "writeCourse", rowId: id } });
    }

    const isUsed = Object.values(_count).some((count) => count > 0);

    if (given.subject === null && isUsed) {
      refuse("inUse");
    }

    await (given.subject === null && !left.some(({ course }) => course)
      ? db.classSubject.delete({ where: { id } })
      : db.classSubject.update({ data: { grades: left }, where: { id } }));
  }, Promise.resolve());
}

async function findGradeClasses({
  db,
  grade,
  now,
  school,
}: {
  db: SchoolsDb;
  grade: string;
  now: Date;
  school: SchoolFacts;
}) {
  const years = await db.schoolYear.findMany({
    omit: { rules: true },
    where: { classes: { some: {} }, state: { not: "closed" } },
  });

  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const year = pickCurrentYear({ day, years }) ?? refuse("notFound");

  const classes = await db.schoolClass.findMany({
    select: { id: true },
    where: { gradeKeys: { has: grade }, yearId: year.id },
  });

  return { classIds: classes.map(({ id }) => id), yearId: year.id };
}

function toHistory({ courseId, grade, subject }: GivenCourse, title: string | undefined) {
  return { course: title ?? null, courseId, grade, subject };
}

/**
 * Who teaches one subject of a class decides that subject's course and no other's. A course of Zoonk's own
 * that the class doesn't have yet is nobody's, so any of its teachers may bring it.
 */
async function holdOwnSubject({
  actor,
  classId,
  db,
  given,
  now,
}: {
  actor: SchoolActor;
  classId: string;
  db: SchoolsDb;
  given: GivenCourse;
  now: Date;
}): Promise<void> {
  const subject = await db.classSubject.findUnique({
    select: { id: true },
    where: { classSubject: { classId, subjectKey: toGivenSubject(given) } },
  });

  const isNew = given.subject === null && !subject;

  const role = await db.schoolRole.findFirst({
    select: { id: true },
    where: {
      ...openRole(now),
      AND: {
        OR: [
          { reach: { in: ["network", "school"] } },
          { classId, reach: "schoolClass" },
          ...(subject ? [{ classSubjectId: subject.id }] : []),
        ],
      },
      personId: actor.personId,
      role: actor.role,
    },
  });

  if (!role && !isNew) {
    refuse("notFound");
  }
}

const toGrade = givenCourseSchema.extend({ schoolId: uuidSchema() });
const toClass = givenCourseSchema.extend({ classId: uuidSchema() });

/** Gives a course to every class of a grade. One nobody wrote yet is owed from now on. */
export const giveCourseToGrade = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "teaching",
  input: toGrade,
  load: loadCourse,
  name: "giveCourseToGrade",
  notOnPhone: "setup",
  output: z.object({ classes: z.number() }),
  run: async ({ db, loaded, now, school }, { schoolId: _schoolId, ...given }) => {
    const { classIds, yearId } = await findGradeClasses({ db, grade: given.grade, now, school });
    const { rules } = await readYear(db, yearId);

    if (classIds.length === 0 || !fitsGrade({ course: loaded, given, rules })) {
      return refuse("notFound");
    }

    await giveToClasses({ classIds, db, given, now });

    return {
      after: toHistory(given, loaded?.title),
      before: null,
      output: { classes: classIds.length },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

export const takeCourseFromGrade = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "teaching",
  input: toGrade,
  load: loadCourse,
  name: "takeCourseFromGrade",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, loaded, now, school }, { schoolId: _schoolId, ...given }) => {
    const { classIds } = await findGradeClasses({ db, grade: given.grade, now, school });
    await takeFromClasses({ classIds, db, given });
    return { after: { course: null }, before: toHistory(given, loaded?.title), output: {} };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** The same for one class, which its own teacher may do. */
export const giveCourseToClass = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "teaching",
  input: toClass,
  load: loadCourse,
  name: "giveCourseToClass",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ actor, db, loaded, now }, { classId, ...given }) => {
    const { gradeKeys, yearId } = await db.schoolClass.findUniqueOrThrow({
      select: { gradeKeys: true, yearId: true },
      where: { id: classId },
    });

    const { rules } = await readYear(db, yearId);

    if (!gradeKeys.includes(given.grade) || !fitsGrade({ course: loaded, given, rules })) {
      return refuse("notFound");
    }

    await holdOwnSubject({ actor, classId, db, given, now });
    await giveToClasses({ classIds: [classId], db, given, now });

    // A course of Zoonk's own is a new subject, so whoever teaches one subject here teaches this one too.
    if (given.subject === null) {
      await teachOwnCourse({ classId, db, given, now, personId: actor.personId });
    }

    return { after: toHistory(given, loaded?.title), before: null, output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});

async function teachOwnCourse({
  classId,
  db,
  given,
  now,
  personId,
}: {
  classId: string;
  db: SchoolsDb;
  given: GivenCourse;
  now: Date;
  personId: string;
}) {
  const teaches = await db.schoolRole.findFirst({
    select: { role: true },
    where: { classSubject: { classId }, endsAt: null, personId, reach: "classSubject" },
  });

  const { id } = await db.classSubject.findFirstOrThrow({
    select: { id: true },
    where: { classId, subjectKey: toGivenSubject(given) },
  });

  if (teaches) {
    await db.schoolRole.createMany({
      data: {
        classSubjectId: id,
        personId,
        reach: "classSubject",
        role: teaches.role,
        startsAt: now,
      },
      skipDuplicates: true,
    });
  }
}

export const takeCourseFromClass = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "teaching",
  input: toClass,
  load: loadCourse,
  name: "takeCourseFromClass",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ actor, db, loaded, now }, { classId, ...given }) => {
    await holdOwnSubject({ actor, classId, db, given, now });
    await takeFromClasses({ classIds: [classId], db, given });
    return { after: { course: null }, before: toHistory(given, loaded?.title), output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});
