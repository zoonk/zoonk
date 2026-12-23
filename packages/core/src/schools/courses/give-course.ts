import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readSchoolCourse, readsWholeCatalog } from "../../courses/school-courses";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type SubjectGrades, subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { listSubjectKeys } from "../classes/make-class";
import { oweSchoolWork } from "../due/school-due";
import { type YearRules } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";
import { readYear } from "../years/saved-year";

type SchoolCourse = Awaited<ReturnType<typeof readSchoolCourse>>;

/**
 * What's given: a subject of the place, with its course once somebody wrote it, or one of Zoonk's own
 * courses, which is a subject of its own.
 */
const courseSchema = z.strictObject({
  courseId: uuidSchema().nullable(),
  grade: z.string(),
  /** Null for a course of Zoonk's own. */
  subject: z.string().nullable(),
});

type Given = z.output<typeof courseSchema>;

function loadCourse({ courseId }: { courseId: string | null }): Promise<SchoolCourse> {
  return courseId ? readSchoolCourse(courseId) : Promise.resolve(null);
}

/** Whether this course is for this grade: it was written for it, or its readers are old enough for ours. */
function fits({
  course,
  given: { courseId, grade, subject },
  rules,
}: {
  course: SchoolCourse;
  given: Given;
  rules: YearRules;
}): boolean {
  if (subject !== null) {
    const isWritten = course?.gradeKey === grade && course.subjectKey === subject;

    return (
      listSubjectKeys({ gradeKeys: [grade], rules }).includes(subject) && (!courseId || isWritten)
    );
  }

  const age = rules.stages.flatMap(({ grades }) => grades).find(({ key }) => key === grade)?.age;

  return (
    age !== undefined &&
    readsWholeCatalog(age) &&
    course !== null &&
    course.isPublished &&
    course.curriculumId === null
  );
}

function toSubjectKey({ courseId, subject }: Given): string {
  return subject ?? toCourseSubject(courseId ?? "");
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
  given: Given;
  now: Date;
}): Promise<void> {
  const subjectKey = toSubjectKey(given);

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
  given: Given;
}): Promise<void> {
  const subjects = await db.classSubject.findMany({
    select: {
      _count: {
        select: { assignments: true, columns: true, results: true, rolls: true, sessions: true },
      },
      grades: true,
      id: true,
    },
    where: { classId: { in: classIds }, subjectKey: toSubjectKey(given) },
  });

  await db.schoolDue.deleteMany({
    where: { kind: "writeCourse", rowId: { in: subjects.map(({ id }) => id) } },
  });

  await subjects.reduce(async (earlier, { _count, grades, id }) => {
    await earlier;

    const left = changeGrade({
      given: {},
      grade: given.grade,
      grades: subjectGradesSchema.parse(grades),
    });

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

function toHistory({ courseId, grade, subject }: Given, title: string | undefined) {
  return { course: title ?? null, courseId, grade, subject };
}

const toGrade = courseSchema.extend({ schoolId: uuidSchema() });
const toClass = courseSchema.extend({ classId: uuidSchema() });

/** Gives a course to every class of a grade. One nobody wrote yet is owed from now on. */
export const giveCourseToGrade = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "teaching",
  input: toGrade,
  load: loadCourse,
  name: "giveCourseToGrade",
  output: z.object({ classes: z.number() }),
  run: async ({ db, loaded, now, school }, { schoolId: _schoolId, ...given }) => {
    const { classIds, yearId } = await findGradeClasses({ db, grade: given.grade, now, school });
    const { rules } = await readYear(db, yearId);

    if (classIds.length === 0 || !fits({ course: loaded, given, rules })) {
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
  output: z.object({}),
  run: async ({ actor, db, loaded, now }, { classId, ...given }) => {
    const { gradeKeys, yearId } = await db.schoolClass.findUniqueOrThrow({
      select: { gradeKeys: true, yearId: true },
      where: { id: classId },
    });

    const { rules } = await readYear(db, yearId);

    if (!gradeKeys.includes(given.grade) || !fits({ course: loaded, given, rules })) {
      return refuse("notFound");
    }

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
  given: Given;
  now: Date;
  personId: string;
}) {
  const teaches = await db.schoolRole.findFirst({
    select: { role: true },
    where: { classSubject: { classId }, endsAt: null, personId, reach: "classSubject" },
  });

  const { id } = await db.classSubject.findFirstOrThrow({
    select: { id: true },
    where: { classId, subjectKey: toSubjectKey(given) },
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
  output: z.object({}),
  run: async ({ db, loaded }, { classId, ...given }) => {
    await takeFromClasses({ classIds: [classId], db, given });
    return { after: { course: null }, before: toHistory(given, loaded?.title), output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});
