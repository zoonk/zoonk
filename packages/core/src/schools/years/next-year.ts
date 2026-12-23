import "server-only";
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
import { findNextClass, listNextClasses } from "./move-up";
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

const HELD = z.object({ outcome: z.literal("failed") });

/** Students whose year was decided, and who stay in their grade. */
async function listHeld(db: SchoolsDb, yearId: string): Promise<Set<string>> {
  const results = await db.termResult.findMany({
    select: { calculated: true, decided: true, enrollmentId: true },
    where: { classSubjectId: null, enrollment: { schoolClass: { yearId } }, termKey: null },
  });

  return new Set(
    results
      .filter(({ calculated, decided }) => HELD.safeParse(decided ?? calculated).success)
      .map(({ enrollmentId }) => enrollmentId),
  );
}

async function isThere(db: SchoolsDb, name: string): Promise<boolean> {
  return (await db.schoolYear.findFirst({ select: { id: true }, where: { name } })) !== null;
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
  students: z.array(studentSchema),
  /** "leaves" after the school's last grade; "unclear" when the office has to say. */
  to: z.union([z.enum(["leaves", "unclear"]), z.object({ classId: z.string() })]),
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
      .object({ ends: z.string(), isMade: z.boolean(), name: z.string(), starts: z.string() })
      .nullable(),
  }),
  run: async ({ db, school, target }) => {
    const year = await readYear(db, target.id);
    const rules = planNextYear({ from: year.rules, school });
    const held = await listHeld(db, year.id);

    const classes = await db.schoolClass.findMany({
      orderBy: { name: "asc" },
      select: {
        enrollments: {
          orderBy: { number: "asc" },
          select: {
            gradeKey: true,
            id: true,
            person: { select: { familyName: true, givenName: true } },
          },
          where: inAtTheEnd(year),
        },
        gradeKeys: true,
        id: true,
        name: true,
      },
      where: { yearId: year.id },
    });

    const groups = classes.flatMap((from) =>
      [...Map.groupBy(from.enrollments, ({ gradeKey }) => gradeKey)].map(([gradeKey, students]) => {
        const next = findNextClass({ classes, from, grade: gradeKey, stages: year.rules.stages });

        const choices = listNextClasses({ classes, grade: gradeKey, stages: year.rules.stages });

        return {
          choices: choices.map(({ id }) => id),
          classId: from.id,
          className: from.name,
          gradeKey,
          students: students.map(({ id, person }) => ({
            ...person,
            enrollmentId: id,
            stays: held.has(id),
          })),
          to: next ?? ("leaves" as const),
        };
      }),
    );

    return {
      classes,
      from: year.name,
      grades: year.rules.stages.flatMap(({ grades }) => grades),
      groups,
      languages: year.rules.languages,
      next: rules && {
        ends: rules.ends,
        isMade: await isThere(db, nameYear(rules)),
        name: nameYear(rules),
        starts: rules.starts,
      },
    };
  },
  target: yearOf,
});

const goesTo = z.union([z.literal("leaves"), z.strictObject({ classId: uuidSchema() })]);

const exceptionSchema = z.strictObject({
  enrollmentId: uuidSchema(),
  to: z.union([goesTo, z.literal("stays")]),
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
    groups: z
      .array(z.strictObject({ classId: uuidSchema(), gradeKey: z.string(), to: goesTo }))
      .max(MOST_GROUPS),
    yearId: uuidSchema(),
  }),
  name: "makeNextYear",
  output: z.object({ students: z.number(), yearId: z.string() }),
  run: async ({ db, now, school }, { exceptions, groups, yearId }) => {
    const from = await holdYear(db, yearId);
    const planned = planNextYear({ from: from.rules, school }) ?? refuse("rules");
    const rules = await followPlaceCurricula(db, planned);
    const name = nameYear(rules);

    const { count } = await db.schoolYear.createMany({
      data: {
        endsOn: new Date(rules.ends),
        name,
        rules,
        startsOn: new Date(rules.starts),
        state: "draft",
      },
      skipDuplicates: true,
    });

    if (count === 0) {
      return refuse("alreadyThere");
    }

    const year = await db.schoolYear.findFirstOrThrow({ select: { id: true }, where: { name } });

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
