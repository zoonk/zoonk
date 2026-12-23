import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { classMeetsSchema } from "../day/class-meets";
import { findCurriculum } from "../places/curricula-for";
import { cycleSchema, localizedSchema } from "../places/place-schema";
import { readYear } from "../years/saved-year";
import { roomSchema, shiftSchema, subjectGradesSchema } from "./class-shape";
import { listSubjectKeys, takesTypedNames } from "./make-class";
import { openRole, teacherSchema } from "./teachers";

const named = z.object({ key: z.string(), name: localizedSchema });

const setupSubjectSchema = z.object({
  /** Null in a grade that follows no official curriculum. */
  grades: z.array(
    z.object({
      course: z.string().nullable(),
      curriculum: z.string().nullable(),
      grade: z.string(),
      /** This class follows its own, and not the year's. */
      isOwn: z.boolean(),
    }),
  ),
  id: z.string(),
  key: z.string(),
  meets: classMeetsSchema,
  teacher: teacherSchema.nullable(),
});

/** Everything one class is set up with, and what it could have. */
export const seeClassSetup = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClassSetup",
  output: z.object({
    /** Subjects of its grades that it doesn't have. */
    canAdd: z.array(named),
    cycle: cycleSchema,
    gradeKeys: z.array(z.string()),
    grades: z.array(named),
    id: z.string(),
    languages: z.array(z.string()),
    name: z.string(),
    /** The school's own curricula. */
    own: z.array(z.object({ name: z.string(), publisherId: z.string() })),
    /** Its school's place, whose official curricula it could follow. */
    place: z.string(),
    room: roomSchema,
    schoolId: z.string(),
    shift: shiftSchema.nullable(),
    students: z.number(),
    subjects: z.array(setupSubjectSchema),
    /** Whether its students can come from a box of names. */
    takesNames: z.boolean(),
    teacher: teacherSchema.nullable(),
    year: z.object({
      id: z.string(),
      name: z.string(),
      state: z.enum(["draft", "open", "closed"]),
      subjects: z.array(named),
    }),
  }),
  run: async ({ db, now, school, target }) => {
    const day = getSchoolDay({ now, timeZone: school.timeZone });

    const teacher = {
      orderBy: { startsAt: "desc" as const },
      select: { person: { select: { familyName: true, givenName: true, id: true } } },
      where: { ...openRole(now), role: "teacher" },
    };

    const row = await db.schoolClass.findUniqueOrThrow({
      select: {
        _count: {
          select: { enrollments: { where: { OR: [{ endsOn: null }, { endsOn: { gte: day } }] } } },
        },
        gradeKeys: true,
        id: true,
        name: true,
        roles: teacher,
        room: true,
        shift: true,
        subjects: {
          select: { grades: true, id: true, meets: true, roles: teacher, subjectKey: true },
        },
        yearId: true,
      },
      where: { id: target.id },
    });

    const { rules, ...year } = await readYear(db, row.yearId);
    const today = day.toISOString().slice(0, 10);
    const order = rules.subjects.map(({ key }) => key);
    const has = new Set(row.subjects.map(({ subjectKey }) => subjectKey));
    const could = new Set(listSubjectKeys({ gradeKeys: row.gradeKeys, rules }));

    return {
      canAdd: rules.subjects.filter(({ key }) => could.has(key) && !has.has(key)),
      cycle: rules.cycle,
      gradeKeys: row.gradeKeys,
      grades: rules.stages.flatMap(({ grades }) => grades),
      id: row.id,
      languages: rules.languages,
      name: row.name,
      own: await db.curriculumFramework.findMany({
        orderBy: { name: "asc" },
        select: { name: true, publisherId: true },
        where: { schoolId: school.id },
      }),
      place: school.place,
      room: roomSchema.parse(row.room),
      schoolId: school.id,
      shift: shiftSchema.nullable().parse(row.shift),
      students: row._count.enrollments,
      subjects: row.subjects
        .toSorted((a, b) => order.indexOf(a.subjectKey) - order.indexOf(b.subjectKey))
        .map(({ grades, id, meets, roles, subjectKey }) => {
          const own = subjectGradesSchema.parse(grades);

          return {
            grades: row.gradeKeys.map((grade) => {
              const set = own.find((one) => one.grade === grade);

              return {
                course: set?.course ?? null,
                curriculum:
                  set?.curriculum ??
                  findCurriculum({ day: today, grade, place: rules, subject: subjectKey }),
                grade,
                isOwn: set?.curriculum !== undefined,
              };
            }),
            id,
            key: subjectKey,
            meets: classMeetsSchema.parse(meets),
            teacher: roles[0]?.person ?? null,
          };
        }),
      takesNames: takesTypedNames(school),
      teacher: row.roles[0]?.person ?? null,
      year: { ...year, subjects: rules.subjects },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
