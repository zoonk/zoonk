import "server-only";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { rulesFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";
import { makeFirstYear } from "../years/first-year";
import { holdUnclosedYear } from "../years/saved-year";
import { classNameSchema } from "./class-shape";
import { readStudentNames } from "./read-student-names";

const MOST_WORDS = 10_000;

/** The subjects a grade has in this year, for one or more grades that share a class. */
export function listSubjectKeys({ gradeKeys, rules }: { gradeKeys: string[]; rules: YearRules }) {
  const keys = new Set(
    gradeKeys.flatMap((grade) =>
      rulesFor({ grade, rules: rules.subjects, stages: rules.stages }).map(({ key }) => key),
    ),
  );

  return rules.subjects.map(({ key }) => key).filter((key) => keys.has(key));
}

export function hasGrade({ gradeKey, rules }: { gradeKey: string; rules: YearRules }): boolean {
  return rules.stages.some(({ grades }) => grades.some(({ key }) => key === gradeKey));
}

/** Names from a box belong to a teacher alone or a practice space. A school brings its list, with its checks. */
export function takesTypedNames({
  keepsRecords,
  kind,
}: Pick<SchoolFacts, "keepsRecords" | "kind">): boolean {
  return kind === "solo" || !keepsRecords;
}

/** People known by a name or a number, each in the class with the number their card shows. */
export async function addTypedStudents({
  classId,
  db,
  gradeKey,
  names,
  startsOn,
  taken = [],
}: {
  classId: string;
  db: SchoolsDb;
  gradeKey: string;
  names: string;
  startsOn: Date;
  /** Numbers the class already uses. */
  taken?: readonly number[];
}): Promise<number> {
  const students = readStudentNames(names);
  const last = Math.max(0, ...taken);

  const people = await db.schoolPerson.createManyAndReturn({
    data: students.map(({ name }) => ({ givenName: name, searchName: normalizeString(name) })),
    select: { id: true },
  });

  await db.enrollment.createMany({
    data: students.flatMap(({ number }, index) => {
      const person = people[index];

      return person
        ? [
            {
              classId,
              gradeKey,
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

/** The year a class made today belongs to. A new school's first class opens its first year too. */
async function findYearToUse({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}) {
  const years = await db.schoolYear.findMany({
    omit: { rules: true },
    where: { state: { not: "closed" } },
  });

  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const current = pickCurrentYear({ day, years });
  return holdUnclosedYear(db, current?.id ?? (await makeFirstYear({ db, now, school })));
}

/** A class with its grades and subjects, and for a teacher alone its students from one box. */
export const makeClass = defineSchoolChange({
  alsoChanges: ["people", "teaching"],
  area: "classes",
  input: z.strictObject({
    gradeKeys: z.array(z.string()).min(1),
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
  output: z.object({ classId: z.string(), students: z.number() }),
  run: async ({ db, now, school }, { gradeKeys, name, students, subjectKeys, yearId }) => {
    const { id, rules } = yearId
      ? await holdUnclosedYear(db, yearId)
      : await findYearToUse({ db, now, school });

    const [gradeKey] = gradeKeys;

    if (!gradeKey || !gradeKeys.every((grade) => hasGrade({ gradeKey: grade, rules }))) {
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
      gradeKey,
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
