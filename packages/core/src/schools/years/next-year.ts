import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { openYear } from "../places/open-year";
import { localizedSchema } from "../places/place-schema";
import { type YearRules } from "../places/year-schema";
import { findSchoolPlace } from "../schools/school-place";
import { copyClasses, inAtTheEnd } from "./copy-classes";
import { isInLastTerm } from "./last-term";
import { findNextClass, getNextGrade, listNextClasses, nameNextClass } from "./move-up";
import { followPlaceCurricula } from "./place-curricula";
import { holdYear, nameYear, readYear } from "./saved-year";

const yearOf = ({ yearId }: { yearId: string }) => ({ year: yearId });

/** Null when the place's law now asks for more than the school decided for itself. */
function planNextYear({
  from,
  school,
}: {
  from: YearRules;
  school: SchoolFacts;
}): YearRules | null {
  const opened = openYear({
    changes: school.settings.place,
    code: school.place,
    year: Number(from.starts.split("-", 1)[0]) + 1,
  });

  return opened.ok ? opened.rules : null;
}

const PASSED = z.object({ outcome: z.literal("passed") });
const HELD = z.object({ outcome: z.literal("failed") });

/** Students whose year was decided, and who stay in their grade. */
async function listHeld(db: SchoolsDb, yearId: string): Promise<Set<string>> {
  const results = await db.query.termResults.findMany({
    columns: { calculated: true, decided: true, enrollmentId: true },
    where: {
      classSubjectId: { isNull: true },
      enrollment: { schoolClass: { yearId } },
      termKey: { isNull: true },
    },
  });

  return new Set(
    results
      // Whoever passes by the rules after a mark was put right isn't held by what people had said before.
      .filter(
        ({ calculated, decided }) =>
          !PASSED.safeParse(calculated).success && HELD.safeParse(decided ?? calculated).success,
      )
      .map(({ enrollmentId }) => enrollmentId),
  );
}

async function isThere(db: SchoolsDb, name: string): Promise<boolean> {
  return (
    (await db.query.schoolYears.findFirst({ columns: { id: true }, where: { name } })) !== undefined
  );
}

const studentSchema = z.object({
  enrollmentId: z.string(),
  familyName: z.string().nullable(),
  givenName: z.string(),
  /** Their year was decided and they stay in this grade. */
  stays: z.boolean(),
});

const groupSchema = z.object({
  /** The classes it can go to. */
  choices: z.array(z.string()),
  classId: z.string(),
  className: z.string(),
  gradeKey: z.string(),
  /** What a class made for them would be called. Null when it's there, or after the place's last grade. */
  newClass: z.string().nullable(),
  students: z.array(studentSchema),
  /** "leaves" where the school ends; "unclear" when the office has to say. */
  to: z.union([z.enum(["leaves", "new", "unclear"]), z.object({ classId: z.string() })]),
});

/** What next year would be, for the office to check before anything is made. */
export const seeNextYear = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ yearId: uuidSchema() }),
  name: "seeNextYear",
  output: z.object({
    classes: z.array(z.object({ id: z.string(), name: z.string() })),
    from: z.string(),
    grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
    groups: z.array(groupSchema),
    languages: z.array(z.string()),
    /** Null when the place's law now asks for more than the school's own rules. */
    next: z
      .object({
        ends: z.string(),
        /** The year before it isn't in its last term yet, so nobody prepares it. */
        isEarly: z.boolean(),
        isMade: z.boolean(),
        name: z.string(),
        starts: z.string(),
      })
      .nullable(),
  }),
  run: async ({ db, now, school, target }) => {
    const year = await readYear(db, target.id);
    const rules = planNextYear({ from: year.rules, school });
    const held = await listHeld(db, year.id);

    const classes = await db.query.schoolClasses.findMany({
      columns: { gradeKeys: true, id: true, name: true },
      orderBy: { name: "asc" },
      where: { yearId: year.id },
      with: {
        enrollments: {
          columns: { gradeKey: true, id: true },
          orderBy: { number: "asc" },
          where: inAtTheEnd(year),
          with: { person: { columns: { familyName: true, givenName: true } } },
        },
      },
    });

    const taken = new Set(classes.map(({ name }) => name));
    const order = year.rules.stages.flatMap(({ grades }) => grades.map(({ key }) => key));

    const groups = classes.flatMap((from) =>
      [...Map.groupBy(from.enrollments, ({ gradeKey }) => gradeKey)].map(([gradeKey, students]) => {
        const { stages } = year.rules;
        const choices = listNextClasses({ classes, grade: gradeKey, stages });
        const next = getNextGrade({ grade: gradeKey, stages });

        return {
          choices: choices.map(({ id }) => id),
          classId: from.id,
          className: from.name,
          gradeKey,
          newClass:
            next && nameNextClass({ from: from.name, grade: gradeKey, next, stages, taken }),
          students: students.map(({ id, person }) => ({
            ...person,
            enrollmentId: id,
            stays: held.has(id),
          })),
          to: findNextClass({ classes, from, grade: gradeKey, stages }) ?? ("leaves" as const),
        };
      }),
    );

    // From the first grade on, and a grade's classes by name.
    groups.sort((a, b) => order.indexOf(a.gradeKey) - order.indexOf(b.gradeKey));

    return {
      classes,
      from: year.name,
      grades: year.rules.stages.flatMap(({ grades }) => grades),
      groups,
      languages: year.rules.languages,
      next: rules && {
        ends: rules.ends,
        isEarly: !isInLastTerm({ now, rules: year.rules, timeZone: school.timeZone }),
        isMade: await isThere(db, nameYear(rules)),
        name: nameYear(rules),
        starts: rules.starts,
      },
    };
  },
  target: yearOf,
});

const classSchema = z.strictObject({ classId: uuidSchema() });

const exceptionSchema = z.strictObject({
  enrollmentId: uuidSchema(),
  to: z.union([z.enum(["leaves", "stays"]), classSchema]),
});

const goingSchema = z.strictObject({
  classId: uuidSchema(),
  gradeKey: z.string(),
  /** "new" makes them a class in their next grade. */
  to: z.union([z.enum(["leaves", "new"]), classSchema]),
});

const MOST_GROUPS = 500;
const MOST_EXCEPTIONS = 5000;

/**
 * Makes next year from this one: the same classes with their subjects and teachers, by today's rules, and
 * every student in their next grade. It waits as a draft until someone opens it.
 */
export const makeNextYear = defineSchoolChange({
  alsoChanges: ["people", "roles", "teaching"],
  area: "classes",
  input: z.strictObject({
    /** One student's own way, when it isn't their class's. */
    exceptions: z.array(exceptionSchema).max(MOST_EXCEPTIONS).default([]),
    groups: z.array(goingSchema).max(MOST_GROUPS),
    yearId: uuidSchema(),
  }),
  name: "makeNextYear",
  output: z.object({ students: z.number(), yearId: z.string() }),
  run: async ({ db, now, school }, { exceptions, groups, yearId }) => {
    const from = await holdYear(db, yearId);
    const planned = planNextYear({ from: from.rules, school }) ?? refuse("rules");
    const rules = await followPlaceCurricula(db, planned);
    const name = nameYear(rules);

    const count =
      (
        await db
          .insert(tables.schoolYears)
          .values({
            endsOn: new Date(rules.ends),
            name,
            rules,
            startsOn: new Date(rules.starts),
            state: "draft",
          })
          .onConflictDoNothing()
      ).rowCount ?? 0;

    if (count === 0) {
      return refuse("alreadyThere");
    }

    const year = foundRow(
      await db.query.schoolYears.findFirst({ columns: { id: true }, where: { name } }),
    );

    const students = await copyClasses({
      db,
      exceptions,
      from,
      groups,
      now,
      rollOrder: findSchoolPlace(school).rollOrder,
      to: { id: year.id, rules },
    });

    return { after: { name, students }, before: null, output: { students, yearId: year.id } };
  },
  target: yearOf,
});
