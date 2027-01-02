import "server-only";
import { foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay, notLeftOn } from "../access/school-day";
import { curriculumCountSchema } from "../curricula/curriculum-count";
import { listFrameworks } from "../curricula/shared-curricula";
import { classMeetsSchema } from "../day/class-meets";
import { findCurriculum } from "../places/curricula-for";
import { isForGrownUps } from "../places/grown-ups";
import { cycleSchema, localizedSchema } from "../places/place-schema";
import { liveRole } from "../roles/role-rules";
import { isOldEnough } from "../work/old-enough";
import { readYear } from "../years/saved-year";
import { overlap } from "./class-hours";
import { roomSchema, shiftSchema, subjectGradesSchema } from "./class-shape";
import { takesTypedNames } from "./make-class";
import { listSubjectKeys } from "./subject-keys";
import { orderTeachers, teacherSchema } from "./teachers";

type Meets = z.output<typeof classMeetsSchema>;

const named = z.object({ key: z.string(), name: localizedSchema });

const setupSubjectSchema = z.object({
  /** Another class its teacher has at one of its hours. */
  clash: z.object({ className: z.string() }).nullable(),
  /** Null in a grade that follows no official curriculum. */
  grades: z.array(
    z.object({
      curriculum: z.string().nullable(),
      grade: z.string(),
      /** This class follows its own, and not the year's. */
      isOwn: z.boolean(),
    }),
  ),
  id: z.string(),
  key: z.string(),
  meets: classMeetsSchema,
  /** Whoever teaches it with them. */
  others: z.array(teacherSchema),
  teacher: teacherSchema.nullable(),
});

function toTeachers(roles: readonly { person: z.output<typeof teacherSchema> }[]) {
  const [teacher = null, ...others] = [
    ...new Map(roles.map(({ person }) => [person.id, person])).values(),
  ];

  return { others, teacher };
}

/** A school rings one bell for all of a shift, so the class with the most hours says when it does. */
function listBells(
  rows: readonly { meets: unknown; schoolClass: { id: string } }[],
): Pick<Meets[number], "ends" | "starts">[] {
  const classes = [...Map.groupBy(rows, ({ schoolClass }) => schoolClass.id).values()].map((own) =>
    own.flatMap(({ meets }) => classMeetsSchema.parse(meets)),
  );

  const [fullest = []] = classes.toSorted((a, b) => b.length - a.length);

  return [
    ...new Map(fullest.map(({ ends, starts }) => [`${starts} ${ends}`, { ends, starts }])).values(),
  ].toSorted((a, b) => a.starts.localeCompare(b.starts));
}

/** Everything one class is set up with, and what it could have. */
export const seeClassSetup = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClassSetup",
  output: z.object({
    /** The times the fullest class of its shift has lessons, for one with no hours yet. */
    bells: z.array(z.object({ ends: z.string(), starts: z.string() })),
    /** Subjects of its grades that it doesn't have. */
    canAdd: z.array(named),
    cycle: cycleSchema,
    gradeKeys: z.array(z.string()),
    grades: z.array(named),
    id: z.string(),
    /** A teacher alone has no other teachers to pick from. */
    isAlone: z.boolean(),
    languages: z.array(z.string()),
    name: z.string(),
    /** A university writes its own subjects, and any other school picks from its place's. */
    namesSubjects: z.boolean(),
    /** Whoever has the whole class with its teacher. */
    others: z.array(teacherSchema),
    /** The school's own curricula. */
    own: z.array(
      z.object({
        counts: z.array(curriculumCountSchema),
        name: z.string(),
        publisherId: z.string(),
      }),
    ),
    /** Its school's place, whose official curricula it could follow. */
    place: z.string(),
    room: roomSchema,
    schoolId: z.string(),
    shift: shiftSchema.nullable(),
    students: z.number(),
    subjects: z.array(setupSubjectSchema),
    /** Every student is old enough for our language courses, whose lessons are read. */
    takesLanguages: z.boolean(),
    /** Whether its students can come from a box of names. */
    takesNames: z.boolean(),
    teacher: teacherSchema.nullable(),
    /** The days of a week it has classes on, from 1 for Monday. */
    week: z.array(z.int()),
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
      columns: {},
      orderBy: orderTeachers,
      where: { ...liveRole(now), role: "teacher" },
      with: { person: { columns: { familyName: true, givenName: true, id: true } } },
    } as const;

    const row = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: { gradeKeys: true, id: true, name: true, room: true, shift: true, yearId: true },
        where: { id: target.id },
        with: {
          enrollments: { columns: { id: true }, where: notLeftOn(day) },
          roles: teacher,
          subjects: {
            columns: { grades: true, id: true, meets: true, subjectKey: true },
            with: { roles: teacher },
          },
        },
      }),
    );

    const teachers = new Set(
      [...row.roles, ...row.subjects.flatMap(({ roles }) => roles)].map(({ person }) => person.id),
    );

    const elsewhere = await db.query.classSubjects.findMany({
      columns: { meets: true },
      where: { classId: { ne: row.id }, schoolClass: { yearId: row.yearId } },
      with: {
        roles: { columns: { personId: true }, where: teacher.where },
        schoolClass: {
          columns: { id: true, name: true, shift: true },
          with: { roles: { columns: { personId: true }, where: teacher.where } },
        },
      },
    });

    const findClash = ({ meets, teacherId }: { meets: Meets; teacherId: string | undefined }) => {
      const other = elsewhere.find(
        (one) =>
          teacherId !== undefined &&
          teachers.has(teacherId) &&
          // Who has the whole class has every subject that names nobody else.
          (one.roles.length > 0 ? one.roles : one.schoolClass.roles).some(
            ({ personId }) => personId === teacherId,
          ) &&
          overlap(meets, classMeetsSchema.parse(one.meets)),
      );

      return other ? { className: other.schoolClass.name } : null;
    };

    const { rules, ...year } = await readYear(db, row.yearId);
    const today = toIsoDay(day);
    const order = rules.subjects.map(({ key }) => key);
    const has = new Set(row.subjects.map(({ subjectKey }) => subjectKey));
    const could = new Set(listSubjectKeys({ gradeKeys: row.gradeKeys, rules }));

    const ages = rules.stages
      .flatMap(({ grades }) => grades)
      .flatMap(({ age, key }) => (row.gradeKeys.includes(key) ? [age] : []));

    return {
      bells: listBells(elsewhere.filter(({ schoolClass }) => schoolClass.shift === row.shift)),
      canAdd: rules.subjects.filter(({ key }) => could.has(key) && !has.has(key)),
      cycle: rules.cycle,
      gradeKeys: row.gradeKeys,
      grades: rules.stages.flatMap(({ grades }) => grades),
      id: row.id,
      isAlone: school.kind === "solo",
      languages: rules.languages,
      name: row.name,
      namesSubjects: isForGrownUps(rules),
      own: await listFrameworks(db, { schoolId: school.id }),
      place: school.place,
      room: roomSchema.parse(row.room),
      schoolId: school.id,
      shift: shiftSchema.nullable().parse(row.shift),
      students: row.enrollments.length,
      subjects: row.subjects
        .toSorted((a, b) => order.indexOf(a.subjectKey) - order.indexOf(b.subjectKey))
        .map(({ grades, id, meets, roles, subjectKey }) => {
          const own = subjectGradesSchema.parse(grades);
          const times = classMeetsSchema.parse(meets);

          return {
            clash: findClash({ meets: times, teacherId: (roles[0] ?? row.roles[0])?.person.id }),
            grades: row.gradeKeys.map((grade) => {
              const set = own.find((one) => one.grade === grade);

              return {
                curriculum:
                  set?.curriculum ??
                  findCurriculum({ day: today, grade, place: rules, subject: subjectKey }),
                grade,
                isOwn: set?.curriculum !== undefined,
              };
            }),
            id,
            key: subjectKey,
            meets: times,
            ...toTeachers(roles),
          };
        }),
      takesLanguages:
        ages.length > 0 && ages.every((age) => isOldEnough({ age, stage: "youngTeens" })),
      takesNames: takesTypedNames(school),
      ...toTeachers(row.roles),
      week: rules.week,
      year: { ...year, subjects: rules.subjects },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
