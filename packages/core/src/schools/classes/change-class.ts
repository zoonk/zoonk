import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { classMeetsSchema } from "../day/class-meets";
import { goingPast, inClassFrom } from "../people/enroll";
import { liveRole } from "../roles/role-rules";
import { followRoundsAgain } from "../rounds/follow-round";
import { holdUnclosedYear, readYear } from "../years/saved-year";
import { readClassRules } from "./class-rules";
import { classNameSchema, roomSchema, shiftSchema, subjectGradesSchema } from "./class-shape";
import { addTypedStudents, takesTypedNames, typedGradesSchema } from "./make-class";
import { hasGrade, listSubjectKeys } from "./subject-keys";
import { listUnusedSubjects } from "./unused-subjects";

const classOf = ({ classId }: { classId: string }) => ({ class: classId });

const subjectOf = ({ classSubjectId }: { classSubjectId: string }) => ({
  classSubject: classSubjectId,
});

const MOST_WORDS = 10_000;

/** The class's own facts. A grade someone in it is in can't leave. */
export const changeClass = defineSchoolChange({
  alsoChanges: ["people", "teaching"],
  area: "classes",
  input: z.strictObject({
    classId: uuidSchema(),
    gradeKeys: z.array(z.string()).min(1).optional(),
    name: classNameSchema.optional(),
    room: z.strictObject(roomSchema.shape).optional(),
    shift: shiftSchema.nullable().optional(),
  }),
  name: "changeClass",
  output: z.object({}),
  run: async ({ db, now, school }, { classId, gradeKeys, name, room, shift }) => {
    const before = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: { gradeKeys: true, name: true, room: true, shift: true, yearId: true },
        where: { id: classId },
      }),
    );

    if (name && name !== before.name) {
      const taken = await db.query.schoolClasses.findFirst({
        columns: { id: true },
        where: { name, yearId: before.yearId },
      });

      if (taken) {
        return refuse("nameTaken");
      }
    }

    if (gradeKeys) {
      const { rules } = await readYear(db, before.yearId);

      if (!gradeKeys.every((gradeKey) => hasGrade({ gradeKey, rules }))) {
        return refuse("notFound");
      }

      const left = await db.query.enrollments.findFirst({
        columns: { id: true },
        where: {
          ...inClassFrom(getSchoolDay({ now, timeZone: school.timeZone })),
          classId,
          gradeKey: { notIn: gradeKeys },
        },
      });

      if (left) {
        return refuse("gradeInUse");
      }
    }

    const after = await db
      .update(tables.schoolClasses)
      .set({ gradeKeys, name, room, shift })
      .where(eq(tables.schoolClasses.id, classId))
      .returning({
        gradeKeys: tables.schoolClasses.gradeKeys,
        name: tables.schoolClasses.name,
        room: tables.schoolClasses.room,
        shift: tables.schoolClasses.shift,
      })
      .then(foundRow);

    if (gradeKeys) {
      await followRoundsAgain(db, now);
    }

    return {
      after: { ...after, room: roomSchema.parse(after.room) },
      before: {
        gradeKeys: before.gradeKeys,
        name: before.name,
        room: roomSchema.parse(before.room),
        shift: before.shift,
      },
      output: {},
    };
  },
  target: classOf,
});

/** More students for a teacher alone, from the same box. */
export const addStudentsToClass = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "people",
  input: z.strictObject({
    classId: uuidSchema(),
    grades: typedGradesSchema,
    students: z.string().min(1).max(MOST_WORDS),
  }),
  name: "addStudentsToClass",
  output: z.object({ students: z.number() }),
  run: async ({ db, now, school }, { classId, grades, students }) => {
    if (!takesTypedNames(school)) {
      return refuse("bringPeople");
    }

    const { gradeKeys, yearId } = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: { gradeKeys: true, yearId: true },
        where: { id: classId },
      }),
    );

    // Two boxes sent at once would give the same numbers.
    await holdUnclosedYear(db, yearId);

    const enrollments = await db.query.enrollments.findMany({
      columns: { number: true },
      where: { classId },
    });

    const added = await addTypedStudents({
      classId,
      db,
      gradeKeys,
      grades,
      names: students,
      startsOn: getSchoolDay({ now, timeZone: school.timeZone }),
      taken: enrollments.flatMap(({ number }) => number ?? []),
    });

    return { after: { students: added }, before: null, output: { students: added } };
  },
  target: classOf,
});

/** Removes a class nobody was ever in and nothing was done in. */
export const removeClass = defineSchoolChange({
  alsoChanges: ["roles", "teaching"],
  area: "classes",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "removeClass",
  output: z.object({}),
  run: async ({ db }, { classId }) => {
    const { enrollments, name, rolls, subjects } = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: { name: true },
        where: { id: classId },
        with: {
          enrollments: { columns: { id: true }, limit: 1, where: goingPast(new Date(0)) },
          rolls: { columns: { id: true }, limit: 1 },
          subjects: { columns: { id: true } },
        },
      }),
    );

    const isUsed =
      enrollments.length + rolls.length > 0 ||
      (await areUsed(
        db,
        subjects.map(({ id }) => id),
      ));

    if (isUsed) {
      return refuse("inUse");
    }

    // Only somebody put in by mistake, who never had a day here.
    await db.delete(tables.enrollments).where(eq(tables.enrollments.classId, classId));

    foundRow(
      await db
        .delete(tables.schoolClasses)
        .where(eq(tables.schoolClasses.id, classId))
        .returning({ id: tables.schoolClasses.id }),
    );

    return { after: { name: null }, before: { name }, output: {} };
  },
  target: classOf,
});

/** Whether a subject holds anything a school's record needs. */
async function areUsed(db: SchoolsDb, ids: string[]): Promise<boolean> {
  const unused = await listUnusedSubjects(db, ids);
  return unused.length < ids.length;
}

export const addClassSubject = defineSchoolChange({
  alsoChanges: ["teaching"],
  area: "classes",
  input: z.strictObject({ classId: uuidSchema(), subjectKey: z.string() }),
  name: "addClassSubject",
  output: z.object({}),
  run: async ({ db, now }, { classId, subjectKey }) => {
    const { gradeKeys, rules } = await readClassRules(db, classId);

    if (!listSubjectKeys({ gradeKeys, rules }).includes(subjectKey)) {
      return refuse("notFound");
    }

    await db.insert(tables.classSubjects).values({ classId, subjectKey }).onConflictDoNothing();
    await followRoundsAgain(db, now);
    return { after: { subjectKey }, before: null, output: {} };
  },
  target: classOf,
});

/** Takes a subject out of a class, while nobody teaches it and nothing was planned, given or marked in it. */
export const removeClassSubject = defineSchoolChange({
  alsoChanges: ["roles", "teaching"],
  area: "classes",
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "removeClassSubject",
  output: z.object({}),
  run: async ({ db, now }, { classSubjectId }) => {
    const teacher = await db.query.schoolRoles.findFirst({
      columns: { id: true },
      where: { ...liveRole(now), classSubjectId },
    });

    if (teacher || (await areUsed(db, [classSubjectId]))) {
      return refuse(teacher ? "hasTeacher" : "inUse");
    }

    const { subjectKey } = foundRow(
      await db
        .delete(tables.classSubjects)
        .where(eq(tables.classSubjects.id, classSubjectId))
        .returning({ subjectKey: tables.classSubjects.subjectKey }),
    );

    return { after: { subjectKey: null }, before: { subjectKey }, output: {} };
  },
  target: subjectOf,
});

/** When a subject meets, by the day of the school's cycle. */
export const setSubjectHours = defineSchoolChange({
  alsoChanges: ["attendance", "teaching"],
  area: "classes",
  input: z.strictObject({ classSubjectId: uuidSchema(), meets: classMeetsSchema }),
  name: "setSubjectHours",
  output: z.object({}),
  run: async ({ db }, { classSubjectId, meets }) => {
    const { meets: before, schoolClass } = foundRow(
      await db.query.classSubjects.findFirst({
        columns: { meets: true },
        where: { id: classSubjectId },
        with: { schoolClass: { columns: { yearId: true } } },
      }),
    );

    const {
      rules: { cycle },
    } = await readYear(db, schoolClass.yearId);

    const lastDay = cycle.by === "classDay" ? cycle.days : cycle.weeks * DAYS_PER_WEEK;

    if (meets.some(({ day }) => day > lastDay)) {
      return refuse("notInCycle");
    }

    foundRow(
      await db
        .update(tables.classSubjects)
        .set({ meets })
        .where(eq(tables.classSubjects.id, classSubjectId))
        .returning({ id: tables.classSubjects.id }),
    );

    return { after: { meets }, before: { meets: classMeetsSchema.parse(before) }, output: {} };
  },
  target: subjectOf,
});

/** The official curriculum one class follows in one grade, when it isn't the year's. */
export const setClassCurriculum = defineSchoolChange({
  alsoChanges: ["teaching"],
  area: "classes",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    /** Null goes back to the year's own choice. */
    curriculum: z.string().nullable(),
    grade: z.string(),
  }),
  name: "setClassCurriculum",
  output: z.object({}),
  run: async ({ db }, { classSubjectId, curriculum, grade }) => {
    const row = foundRow(
      await db.query.classSubjects.findFirst({
        columns: { grades: true },
        where: { id: classSubjectId },
        with: { schoolClass: { columns: { gradeKeys: true } } },
      }),
    );

    const isKnown =
      curriculum === null ||
      (await db.query.curriculumFrameworks.findFirst({
        columns: { id: true },
        where: { publisherId: curriculum },
      })) !== undefined;

    if (!isKnown || !row.schoolClass.gradeKeys.includes(grade)) {
      return refuse("notFound");
    }

    const grades = subjectGradesSchema.parse(row.grades);
    const { curriculum: before, ...rest } = grades.find((one) => one.grade === grade) ?? { grade };

    foundRow(
      await db
        .update(tables.classSubjects)
        .set({
          grades: [
            ...grades.filter((one) => one.grade !== grade),
            { ...rest, ...(curriculum && { curriculum }) },
          ],
        })
        .where(eq(tables.classSubjects.id, classSubjectId))
        .returning({ id: tables.classSubjects.id }),
    );

    return {
      after: { curriculum, grade },
      before: { curriculum: before ?? null, grade },
      output: {},
    };
  },
  target: subjectOf,
});
