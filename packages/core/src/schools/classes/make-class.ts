import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { toSchoolSearch } from "../official-schools/official-school";
import { findOrOpenYear } from "../years/first-year";
import { holdUnclosedYear } from "../years/saved-year";
import { classNameSchema } from "./class-shape";
import { readStudentNames } from "./read-student-names";
import { hasGrade, listSubjectKeys } from "./subject-keys";

const MOST_WORDS = 10_000;

/** Names from a box belong to a teacher alone or a practice space. A school brings its list, with its checks. */
export function takesTypedNames({
  keepsRecords,
  kind,
}: Pick<SchoolFacts, "keepsRecords" | "kind">): boolean {
  return kind === "solo" || !keepsRecords;
}

/** By the number beside each name under the box. A class of one grade needs none. */
export const typedGradesSchema = z.record(z.string(), z.string()).default({});

/** People known by a name or a number, each in the class with the number their card shows. */
export async function addTypedStudents({
  classId,
  db,
  gradeKeys,
  grades,
  names,
  startsOn,
  taken = [],
}: {
  classId: string;
  db: SchoolsDb;
  gradeKeys: readonly string[];
  grades: z.output<typeof typedGradesSchema>;
  names: string;
  startsOn: Date;
  /** Numbers the class already uses. */
  taken?: readonly number[];
}): Promise<number> {
  const students = readStudentNames(names);
  const last = Math.max(0, ...taken);
  const [only, ...others] = gradeKeys;

  /** The class's one, or what somebody picked. Nobody gets the first of several by themselves. */
  const gradeOf = (number: number): string => {
    const picked = others.length > 0 ? grades[String(number)] : only;
    return picked && gradeKeys.includes(picked) ? picked : refuse("whichGrade");
  };

  const people = await db.schoolPerson.createManyAndReturn({
    data: students.map(({ name }) => ({ givenName: name, searchName: toSchoolSearch(name) })),
    select: { id: true },
  });

  await db.enrollment.createMany({
    data: students.flatMap(({ number }, index) => {
      const person = people[index];

      return person
        ? [
            {
              classId,
              gradeKey: gradeOf(number),
              number: taken.length > 0 ? last + index + 1 : number,
              personId: person.id,
              startsOn,
            },
          ]
        : [];
    }),
  });

  return people.length;
}

/** A class with its grades and subjects, and for a teacher alone its students from one box. */
export const makeClass = defineSchoolChange({
  alsoChanges: ["people", "teaching"],
  area: "classes",
  input: z.strictObject({
    gradeKeys: z.array(z.string()).min(1),
    grades: typedGradesSchema,
    name: classNameSchema,
    schoolId: uuidSchema(),
    /** First names or numbers, as they were typed. */
    students: z.string().max(MOST_WORDS).default(""),
    /** Every subject of its grades when it's left out. */
    subjectKeys: z.array(z.string()).min(1).optional(),
    /** The year being made ready, instead of the one running. */
    yearId: uuidSchema().optional(),
  }),
  name: "makeClass",
  notOnPhone: "setup",
  output: z.object({ classId: z.string(), students: z.number() }),
  run: async ({ db, now, school }, { gradeKeys, grades, name, students, subjectKeys, yearId }) => {
    // A new school's first class opens its first year too.
    const year = yearId ? { id: yearId } : await findOrOpenYear({ db, now, school });
    const { id, rules } = await holdUnclosedYear(db, year.id);

    if (!gradeKeys.every((grade) => hasGrade({ gradeKey: grade, rules }))) {
      return refuse("notFound");
    }

    if (students.trim() && !takesTypedNames(school)) {
      return refuse("bringPeople");
    }

    const { count } = await db.schoolClass.createMany({
      data: { gradeKeys, name, yearId: id },
      skipDuplicates: true,
    });

    if (count === 0) {
      return refuse("nameTaken");
    }

    const { id: classId } = await db.schoolClass.findUniqueOrThrow({
      select: { id: true },
      where: { yearName: { name, yearId: id } },
    });

    const every = listSubjectKeys({ gradeKeys, rules });

    await db.classSubject.createMany({
      data: every
        .filter((subjectKey) => subjectKeys?.includes(subjectKey) ?? true)
        .map((subjectKey) => ({ classId, subjectKey })),
    });

    const added = await addTypedStudents({
      classId,
      db,
      gradeKeys,
      grades,
      names: students,
      startsOn: getSchoolDay({ now, timeZone: school.timeZone }),
    });

    return {
      after: { gradeKeys, name, students: added },
      before: null,
      output: { classId, students: added },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
