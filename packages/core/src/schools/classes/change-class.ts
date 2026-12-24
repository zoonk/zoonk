import "server-only";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { classMeetsSchema } from "../day/class-meets";
import { goingPast, inClassFrom } from "../people/enroll";
import { holdUnclosedYear, readYear } from "../years/saved-year";
import { classNameSchema, roomSchema, shiftSchema, subjectGradesSchema } from "./class-shape";
import { addTypedStudents, takesTypedNames } from "./make-class";
import { hasGrade, listSubjectKeys } from "./subject-keys";
import { openRole } from "./teachers";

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
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, now, school }, { classId, gradeKeys, name, room, shift }) => {
    const facts = { gradeKeys: true, name: true, room: true, shift: true } as const;

    const before = await db.schoolClass.findUniqueOrThrow({
      select: { ...facts, yearId: true },
      where: { id: classId },
    });

    if (name && name !== before.name) {
      const taken = await db.schoolClass.findUnique({
        select: { id: true },
        where: { yearName: { name, yearId: before.yearId } },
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

      const left = await db.enrollment.findFirst({
        select: { id: true },
        where: {
          ...inClassFrom(db, getSchoolDay({ now, timeZone: school.timeZone })),
          classId,
          gradeKey: { notIn: gradeKeys },
        },
      });

      if (left) {
        return refuse("gradeInUse");
      }
    }

    const after = await db.schoolClass.update({
      data: { gradeKeys, name, room, shift },
      select: facts,
      where: { id: classId },
    });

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
    gradeKey: z.string(),
    students: z.string().min(1).max(MOST_WORDS),
  }),
  name: "addStudentsToClass",
  notOnPhone: "setup",
  output: z.object({ students: z.number() }),
  run: async ({ db, now, school }, { classId, gradeKey, students }) => {
    if (!takesTypedNames(school)) {
      return refuse("bringPeople");
    }

    const { gradeKeys, yearId } = await db.schoolClass.findUniqueOrThrow({
      select: { gradeKeys: true, yearId: true },
      where: { id: classId },
    });

    if (!gradeKeys.includes(gradeKey)) {
      return refuse("notFound");
    }

    // Two boxes sent at once would give the same numbers.
    await holdUnclosedYear(db, yearId);

    const enrollments = await db.enrollment.findMany({
      select: { number: true },
      where: { classId },
    });

    const added = await addTypedStudents({
      classId,
      db,
      gradeKey,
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
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db }, { classId }) => {
    const wasThere = goingPast(db, new Date(0));

    const { _count, name, subjects } = await db.schoolClass.findUniqueOrThrow({
      select: {
        _count: { select: { enrollments: { where: wasThere }, rolls: true } },
        name: true,
        subjects: { select: { id: true } },
      },
      where: { id: classId },
    });

    const isUsed =
      _count.enrollments + _count.rolls > 0 ||
      (await areUsed(
        db,
        subjects.map(({ id }) => id),
      ));

    if (isUsed) {
      return refuse("inUse");
    }

    // Only somebody put in by mistake, who never had a day here.
    await db.enrollment.deleteMany({ where: { classId } });
    await db.schoolClass.delete({ where: { id: classId } });
    return { after: { name: null }, before: { name }, output: {} };
  },
  target: classOf,
});

/** Whether a subject holds anything a school's record needs. */
async function areUsed(db: SchoolsDb, ids: string[]): Promise<boolean> {
  const subject = await db.classSubject.findFirst({
    select: { id: true },
    where: {
      OR: [
        { sessions: { some: {} } },
        { assignments: { some: {} } },
        { columns: { some: {} } },
        { results: { some: {} } },
        { rolls: { some: {} } },
      ],
      id: { in: ids },
    },
  });

  return subject !== null;
}

export const addClassSubject = defineSchoolChange({
  alsoChanges: ["teaching"],
  area: "classes",
  input: z.strictObject({ classId: uuidSchema(), subjectKey: z.string() }),
  name: "addClassSubject",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db }, { classId, subjectKey }) => {
    const { gradeKeys, yearId } = await db.schoolClass.findUniqueOrThrow({
      select: { gradeKeys: true, yearId: true },
      where: { id: classId },
    });

    const { rules } = await readYear(db, yearId);

    if (!listSubjectKeys({ gradeKeys, rules }).includes(subjectKey)) {
      return refuse("notFound");
    }

    await db.classSubject.createMany({ data: { classId, subjectKey }, skipDuplicates: true });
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
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, now }, { classSubjectId }) => {
    const teacher = await db.schoolRole.findFirst({
      select: { id: true },
      where: { ...openRole(now), classSubjectId },
    });

    if (teacher || (await areUsed(db, [classSubjectId]))) {
      return refuse(teacher ? "hasTeacher" : "inUse");
    }

    const { subjectKey } = await db.classSubject.delete({
      select: { subjectKey: true },
      where: { id: classSubjectId },
    });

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
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db }, { classSubjectId, meets }) => {
    const { meets: before, schoolClass } = await db.classSubject.findUniqueOrThrow({
      select: { meets: true, schoolClass: { select: { yearId: true } } },
      where: { id: classSubjectId },
    });

    const {
      rules: { cycle },
    } = await readYear(db, schoolClass.yearId);

    const lastDay = cycle.by === "classDay" ? cycle.days : cycle.weeks * DAYS_PER_WEEK;

    if (meets.some(({ day }) => day > lastDay)) {
      return refuse("notInCycle");
    }

    await db.classSubject.update({ data: { meets }, where: { id: classSubjectId } });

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
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db }, { classSubjectId, curriculum, grade }) => {
    const row = await db.classSubject.findUniqueOrThrow({
      select: { grades: true, schoolClass: { select: { gradeKeys: true } } },
      where: { id: classSubjectId },
    });

    const isKnown =
      curriculum === null ||
      (await db.curriculumFramework.findFirst({
        select: { id: true },
        where: { publisherId: curriculum },
      })) !== null;

    if (!isKnown || !row.schoolClass.gradeKeys.includes(grade)) {
      return refuse("notFound");
    }

    const grades = subjectGradesSchema.parse(row.grades);
    const { curriculum: before, ...rest } = grades.find((one) => one.grade === grade) ?? { grade };

    await db.classSubject.update({
      data: {
        grades: [
          ...grades.filter((one) => one.grade !== grade),
          { ...rest, ...(curriculum && { curriculum }) },
        ],
      },
      where: { id: classSubjectId },
    });

    return {
      after: { curriculum, grade },
      before: { curriculum: before ?? null, grade },
      output: {},
    };
  },
  target: subjectOf,
});
