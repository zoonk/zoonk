import "server-only";
import { foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readSchoolCourse } from "../../courses/school-courses";
import { type SchoolActor, defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readClassRules } from "../classes/class-rules";
import { getSubjectCourse } from "../classes/class-shape";
import { startWritingLessons } from "../due/start-due-work";
import { liveRole } from "../roles/role-rules";
import { pickCurrentYear } from "../years/current-year";
import { readYear } from "../years/saved-year";
import { findGifted, giveToClasses, takeBack } from "./course-gifts";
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
  const years = await db.query.schoolYears.findMany({
    columns: { rules: false },
    where: { classes: true, state: { ne: "closed" } },
  });

  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const year = pickCurrentYear({ day, years }) ?? refuse("notFound");

  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true },
    where: { gradeKeys: { arrayContains: [grade] }, yearId: year.id },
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
  now,
  subjectKey,
}: {
  actor: SchoolActor;
  classId: string;
  db: SchoolsDb;
  now: Date;
  subjectKey: string;
}): Promise<void> {
  const subject = await db.query.classSubjects.findFirst({
    columns: { id: true },
    where: { classId, subjectKey },
  });

  const isNew = getSubjectCourse(subjectKey) !== null && !subject;

  const role = await db.query.schoolRoles.findFirst({
    columns: { id: true },
    where: {
      ...liveRole(now),
      AND: [
        {
          OR: [
            { reach: { in: ["network", "school"] } },
            { classId, reach: "schoolClass" },
            ...(subject ? [{ classSubjectId: subject.id }] : []),
          ],
        },
      ],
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
  needsLessons: true,
  /** `giftId` is what Undo names, so it takes back this press and nothing else. */
  output: z.object({ classes: z.number(), giftId: uuidSchema() }),
  run: async ({ db, loaded, now, school }, { schoolId: _schoolId, ...given }) => {
    const { classIds, yearId } = await findGradeClasses({ db, grade: given.grade, now, school });
    const { rules } = await readYear(db, yearId);

    if (classIds.length === 0 || !fitsGrade({ course: loaded, given, rules })) {
      return refuse("notFound");
    }

    const { changed, giftId } = await giveToClasses({ classIds, db, given, now });

    return {
      after: toHistory(given, loaded?.title),
      before: null,
      output: { classes: changed, giftId },
    };
  },
  starts: () => startWritingLessons(),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Takes back one press that gave a course to a grade, from the classes it changed and nobody changed since. */
export const takeCourseFromGrade = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "teaching",
  input: z.strictObject({ giftId: uuidSchema(), schoolId: uuidSchema() }),
  name: "takeCourseFromGrade",
  needsLessons: true,
  output: z.object({ classes: z.number() }),
  run: async ({ db, now }, { giftId }) => {
    const gifted = await findGifted({ db, giftId });
    await takeBack({ db, gifted, now });
    return { after: { course: null }, before: null, output: { classes: gifted.length } };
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
  needsLessons: true,
  output: z.object({ giftId: uuidSchema() }),
  run: async ({ actor, db, loaded, now }, { classId, ...given }) => {
    const { gradeKeys, rules } = await readClassRules(db, classId);

    if (!gradeKeys.includes(given.grade) || !fitsGrade({ course: loaded, given, rules })) {
      return refuse("notFound");
    }

    await holdOwnSubject({ actor, classId, db, now, subjectKey: toGivenSubject(given) });
    const { giftId } = await giveToClasses({ classIds: [classId], db, given, now });

    // A course of Zoonk's own is a new subject, so whoever teaches one subject here teaches this one too.
    if (given.subject === null) {
      await teachOwnCourse({ classId, db, given, now, personId: actor.personId });
    }

    return { after: toHistory(given, loaded?.title), before: null, output: { giftId } };
  },
  starts: () => startWritingLessons(),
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
  const teaches = await db.query.schoolRoles.findFirst({
    columns: { endsAt: true, role: true },
    // The lasting one first, and a substitute's own ends with the rest of what they have there.
    orderBy: { endsAt: "desc" },
    where: { ...liveRole(now), classSubject: { classId }, personId, reach: "classSubject" },
  });

  const { id } = foundRow(
    await db.query.classSubjects.findFirst({
      columns: { id: true },
      where: { classId, subjectKey: toGivenSubject(given) },
    }),
  );

  const has = await db.$count(
    tables.schoolRoles,
    matching.schoolRoles({ ...liveRole(now), classSubjectId: id, personId }),
  );

  if (teaches && has === 0) {
    await db
      .insert(tables.schoolRoles)
      .values({
        classSubjectId: id,
        endsAt: teaches.endsAt,
        personId,
        reach: "classSubject",
        role: teaches.role,
        startsAt: now,
      })
      .onConflictDoNothing();
  }
}

export const takeCourseFromClass = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "teaching",
  input: z.strictObject({ classId: uuidSchema(), giftId: uuidSchema() }),
  name: "takeCourseFromClass",
  needsLessons: true,
  output: z.object({}),
  run: async ({ actor, db, now }, { classId, giftId }) => {
    const gifted = await findGifted({ classId, db, giftId });

    for (const { subjectKey } of gifted) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await holdOwnSubject({ actor, classId, db, now, subjectKey });
    }

    await takeBack({ db, gifted, now });
    return { after: { course: null }, before: null, output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});
