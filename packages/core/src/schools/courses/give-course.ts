import { foundRow, matching, tables } from "@zoonk/db";
import "server-only";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readSchoolCourse } from "../../courses/school-courses";
import { readAdultLanguages } from "../../library/courses/load-language-path";
import { type SchoolActor, defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readClassRules } from "../classes/class-rules";
import { toCourseSubject } from "../classes/class-shape";
import { oweSchoolWork } from "../due/school-due";
import { classLanguage } from "../language/class-language";
import { liveRole } from "../roles/role-rules";
import { pickCurrentYear } from "../years/current-year";
import { readYear } from "../years/saved-year";
import { findGifted, giveToClasses, takeBack } from "./course-gifts";
import { type GivenCourse, fitsGrade, givenCourseSchema } from "./given-course";

const loadCourse = ({ courseId }: GivenCourse) => readSchoolCourse(courseId);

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

function toHistory({ courseId, grade }: GivenCourse, title: string | undefined) {
  return { course: title ?? null, courseId, grade };
}

/** A course the class doesn't have yet is nobody's, so any of its teachers may bring it. Then it's whose it is. */
async function holdOwnCourse({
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

  if (!subject) {
    return;
  }

  const role = await db.query.schoolRoles.findFirst({
    columns: { id: true },
    where: {
      ...liveRole(now),
      AND: [
        {
          OR: [
            { reach: { in: ["network", "school"] } },
            { classId, reach: "schoolClass" },
            { classSubjectId: subject.id },
          ],
        },
      ],
      personId: actor.personId,
      role: actor.role,
    },
  });

  if (!role) {
    refuse("notFound");
  }
}

const toGrade = givenCourseSchema.extend({ schoolId: uuidSchema() });
const toClass = givenCourseSchema.extend({ classId: uuidSchema() });

/** Gives one of our courses to every class of a grade. */
export const giveCourseToGrade = defineSchoolChange({
  alsoChanges: ["classes", "learning"],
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

    if (classIds.length === 0 || !fitsGrade({ course: loaded, grade: given.grade, rules })) {
      return refuse("notFound");
    }

    const { changed, giftId } = await giveToClasses({ classIds, db, given });

    return {
      after: toHistory(given, loaded?.title),
      before: null,
      output: { classes: changed, giftId },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Takes back one press that gave a course to a grade, from the classes it changed and nobody changed since. */
export const takeCourseFromGrade = defineSchoolChange({
  alsoChanges: ["classes", "learning"],
  area: "teaching",
  input: z.strictObject({ giftId: uuidSchema(), schoolId: uuidSchema() }),
  name: "takeCourseFromGrade",
  needsLessons: true,
  output: z.object({ classes: z.number() }),
  run: async ({ db }, { giftId }) => {
    const gifted = await findGifted({ db, giftId });
    await takeBack({ db, giftId, gifted });
    return { after: { course: null }, before: null, output: { classes: gifted.length } };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** The same for one class, which its own teacher may do. */
export const giveCourseToClass = defineSchoolChange({
  alsoChanges: ["classes", "learning"],
  area: "teaching",
  input: toClass,
  load: loadCourse,
  name: "giveCourseToClass",
  needsLessons: true,
  output: z.object({ giftId: uuidSchema() }),
  run: async ({ actor, db, loaded, now }, { classId, ...given }) => {
    const { gradeKeys, rules } = await readClassRules(db, classId);

    if (
      !gradeKeys.includes(given.grade) ||
      !fitsGrade({ course: loaded, grade: given.grade, rules })
    ) {
      return refuse("notFound");
    }

    const subjectKey = toCourseSubject(given.courseId);
    await holdOwnCourse({ actor, classId, db, now, subjectKey });
    const { giftId } = await giveToClasses({ classIds: [classId], db, given });

    // It's a new subject, so whoever teaches one subject here teaches this one too.
    await teachOwnCourse({ classId, db, now, personId: actor.personId, subjectKey });

    return { after: toHistory(given, loaded?.title), before: null, output: { giftId } };
  },
  target: ({ classId }) => ({ class: classId }),
});

export const giveLanguageToClass = defineSchoolChange({
  alsoChanges: ["classes", "learning"],
  area: "teaching",
  input: z.strictObject({
    classId: uuidSchema(),
    reads: z
      .enum(SUPPORTED_LOCALES)
      .optional()
      .describe("What they read at home. Asked for the language the school teaches in"),
    start: z.enum(["first", "check"]).optional(),
    targetLanguage: z.string().max(10).refine(isTTSSupportedLanguage),
  }),
  isOnPhone: true,
  load: readAdultLanguages,
  name: "giveLanguageToClass",
  needsLessons: true,
  output: z.object({ classSubjectId: uuidSchema(), courseId: uuidSchema() }),
  run: async ({ actor, db, loaded, now }, { classId, reads, start, targetLanguage }) => {
    const { gradeKeys, rules } = await readClassRules(db, classId);

    const { courseId, grades, subjectKey } = classLanguage({
      check: start === "check",
      gradeKeys,
      loaded,
      reads,
      rules,
      targetLanguage,
    });

    const [added] = await db
      .insert(tables.classSubjects)
      .values({ classId, grades, subjectKey })
      .onConflictDoNothing()
      .returning({ id: tables.classSubjects.id });

    if (!added) {
      await holdOwnCourse({ actor, classId, db, now, subjectKey });
    }

    const { id: classSubjectId } = foundRow(
      await db.query.classSubjects.findFirst({
        columns: { id: true },
        where: { classId, subjectKey },
      }),
    );

    await teachOwnCourse({ classId, db, now, personId: actor.personId, subjectKey });
    await oweSchoolWork(db, { dueAt: now, kind: "writeLanguageLesson", rowId: classSubjectId });

    return {
      after: { courseId, targetLanguage },
      before: null,
      output: { classSubjectId, courseId },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

async function teachOwnCourse({
  classId,
  db,
  now,
  personId,
  subjectKey,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
  subjectKey: string;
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
      where: { classId, subjectKey },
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
  alsoChanges: ["classes", "learning"],
  area: "teaching",
  input: z.strictObject({ classId: uuidSchema(), giftId: uuidSchema() }),
  name: "takeCourseFromClass",
  needsLessons: true,
  output: z.object({}),
  run: async ({ actor, db, now }, { classId, giftId }) => {
    const gifted = await findGifted({ classId, db, giftId });

    for (const { subjectKey } of gifted) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await holdOwnCourse({ actor, classId, db, now, subjectKey });
    }

    await takeBack({ db, giftId, gifted });
    return { after: { course: null }, before: null, output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});
