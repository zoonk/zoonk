import "server-only";
import { type Filter, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { classMeetsSchema } from "../day/class-meets";
import { findPlace } from "../places/find-place";
import { matchTermChoice, openTerms } from "../places/open-year";
import { type Cycle, type Stage, cycleSchema, dayLengthSchema } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";
import { findSchoolPlace } from "../schools/school-place";
import { changeSettings } from "../settings/change-settings";
import { setRuleForGrades } from "../settings/rule-by-grade";
import { holdUnclosedYear, saveYearRules } from "./saved-year";

const yearOf = ({ yearId }: { yearId: string }) => ({ year: yearId });
const dates = { ends: z.iso.date(), starts: z.iso.date() };
const DAY_AREAS = ["attendance", "teaching"] as const;

const toDates = ({ ends, starts, terms }: Pick<YearRules, "ends" | "starts" | "terms">) => ({
  ends,
  starts,
  terms: terms.map((term) => ({ ends: term.ends, key: term.key, starts: term.starts })),
});

/** Whoever was in a class for the whole year is there for the whole of it still. A day somebody chose stays. */
async function movePlaces(
  db: SchoolsDb,
  { from, id, to }: { from: YearRules; id: string; to: YearRules },
): Promise<void> {
  const schoolClass = { yearId: id } satisfies Filter<"schoolClasses">;

  await db
    .update(tables.enrollments)
    .set({ startsOn: new Date(to.starts) })
    .where(matching.enrollments({ schoolClass, startsOn: { eq: new Date(from.starts) } }));

  // Only a draft's places have a last day and no reason for it.
  await db
    .update(tables.enrollments)
    .set({ endsOn: new Date(to.ends) })
    .where(
      matching.enrollments({
        endsOn: { eq: new Date(from.ends) },
        schoolClass,
        whyEnded: { isNull: true },
      }),
    );
}

/** The first and last day of the year and of each of its terms. */
export const setYearDates = defineSchoolChange({
  alsoChanges: DAY_AREAS,
  area: "classes",
  input: z.strictObject({
    ...dates,
    terms: z.array(z.strictObject({ ...dates, key: z.string() })).min(1),
    yearId: uuidSchema(),
  }),
  name: "setYearDates",
  output: z.object({}),
  run: async ({ db, target }, { ends, starts, terms }) => {
    const { id, rules } = await holdUnclosedYear(db, target.id);

    const moved = rules.terms.map((term) => {
      const { ends: last, starts: first } = terms.find(({ key }) => key === term.key) ?? term;
      return { ...term, ends: last, starts: first };
    });

    const after = await saveYearRules(db, { id, rules: { ...rules, ends, starts, terms: moved } });
    await movePlaces(db, { from: rules, id, to: after });
    return { after: toDates(after), before: toDates(rules), output: {} };
  },
  target: yearOf,
});

/** Whether anyone was marked in this year, after which its terms stay the ones it has. */
async function hasMarks(db: SchoolsDb, yearId: string): Promise<boolean> {
  const inYear = { schoolClass: { yearId } } satisfies Filter<"classSubjects">;

  // One transaction has one connection, so these take turns.
  const column = await db.query.markColumns.findFirst({
    columns: { id: true },
    where: { classSubject: inYear },
  });

  return (
    column !== undefined ||
    (await db.query.termResults.findFirst({
      columns: { id: true },
      where: { enrollment: inYear },
    })) !== undefined
  );
}

/** Semesters, quarters or whatever this place splits a year into. */
export const splitYear = defineSchoolChange({
  alsoChanges: ["marks", "results", "settings", "teaching"],
  area: "classes",
  input: z.strictObject({ into: z.string(), yearId: uuidSchema() }),
  name: "splitYear",
  output: z.object({}),
  run: async ({ db, school }, { into, yearId }) => {
    const { id, rules } = await holdUnclosedYear(db, yearId);
    const place = findSchoolPlace(school);
    const choice = place.terms.find(({ key }) => key === into);

    if (!choice) {
      return refuse("notFound");
    }

    if (await hasMarks(db, id)) {
      return refuse("hasMarks");
    }

    const terms = [choice, ...place.terms.filter(({ key }) => key !== into)];
    const next = { terms: openTerms({ choice, rules }), words: choice.words ?? {} };

    await changeSettings(db, {
      schoolId: school.id,
      toNext: (settings) => ({ place: { ...settings.place, terms } }),
    });

    await saveYearRules(db, { id, rules: { ...rules, ...next } });

    return {
      after: { into },
      before: { into: matchTermChoice({ place, rules })?.key ?? null },
      output: {},
    };
  },
  target: yearOf,
});

function readFuture({
  place,
  school,
}: {
  place: SchoolFacts["settings"]["place"];
  school: SchoolFacts;
}) {
  const { dayLength = [], stages } = findPlace({ changes: place, code: school.place });
  return { dayLength, stages };
}

function isReached({
  key,
  reach,
  stage,
}: {
  key: string;
  reach: readonly string[] | undefined;
  stage: Stage;
}): boolean {
  return !reach || reach.includes(key) || reach.includes(stage.key);
}

/** How long a school day is, for the hours a place's law counts. Grades nobody named keep theirs. */
export const setDayLength = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "classes",
  input: z.strictObject({
    /** The grades or stages it's for. The whole school when it's left out. */
    for: dayLengthSchema.shape.for,
    minutes: dayLengthSchema.shape.minutes,
    yearId: uuidSchema(),
  }),
  name: "setDayLength",
  output: z.object({}),
  run: async ({ db, school }, { for: reach, minutes, yearId }) => {
    const { id, rules } = await holdUnclosedYear(db, yearId);

    const grades = rules.stages.flatMap((stage) =>
      stage.grades.map(({ key }) => key).filter((key) => isReached({ key, reach, stage })),
    );

    const [grade] = grades;

    if (!grade) {
      return refuse("notFound");
    }

    const toDayLength = ({ dayLength, stages }: Pick<YearRules, "dayLength" | "stages">) =>
      setRuleForGrades({ grades, rule: { minutes }, rules: dayLength, stages });

    // The years to come may already say something else for the other grades.
    await changeSettings(db, {
      schoolId: school.id,
      toNext: ({ place }) => ({
        place: { ...place, dayLength: toDayLength(readFuture({ place, school })) },
      }),
    });

    await saveYearRules(db, { id, rules: { ...rules, dayLength: toDayLength(rules) } });

    return {
      after: { minutes },
      before: {
        minutes: ruleFor({ grade, rules: rules.dayLength, stages: rules.stages })?.minutes ?? null,
      },
      output: {},
    };
  },
  target: yearOf,
});

/**
 * The hours a class already has, on the new cycle. A weekly class meets every week of a longer one. Between
 * weeks and A and B days nothing lines up, so they start over.
 */
function moveMeets({ from, meets, to }: { from: Cycle; meets: unknown; to: Cycle }) {
  const times = classMeetsSchema.parse(meets);

  if (from.by !== "week" || to.by !== "week") {
    return [];
  }

  const lastDay = to.weeks * DAYS_PER_WEEK;

  return times.flatMap((time) =>
    Array.from({ length: Math.ceil(to.weeks / from.weeks) }, (_, round) => ({
      ...time,
      day: time.day + round * from.weeks * DAYS_PER_WEEK,
    })).filter(({ day }) => day <= lastDay),
  );
}

/** How the timetable comes round: every week, every two, or by A and B days. */
export const setSchoolCycle = defineSchoolChange({
  alsoChanges: ["attendance", "settings", "teaching"],
  area: "classes",
  input: z.strictObject({ cycle: cycleSchema, yearId: uuidSchema() }),
  name: "setSchoolCycle",
  output: z.object({}),
  run: async ({ db, school }, { cycle, yearId }) => {
    const { id, rules } = await holdUnclosedYear(db, yearId);

    const subjects = await db.query.classSubjects.findMany({
      columns: { id: true, meets: true },
      where: { RAW: (row) => jsonAt(row.meets).ne([]), schoolClass: { yearId } },
    });

    await subjects.reduce(async (earlier, subject) => {
      await earlier;

      foundRow(
        await db
          .update(tables.classSubjects)
          .set({ meets: moveMeets({ from: rules.cycle, meets: subject.meets, to: cycle }) })
          .where(eq(tables.classSubjects.id, subject.id))
          .returning({ id: tables.classSubjects.id }),
      );
    }, Promise.resolve());

    await changeSettings(db, {
      schoolId: school.id,
      toNext: (settings) => ({ place: { ...settings.place, cycle } }),
    });

    await saveYearRules(db, { id, rules: { ...rules, cycle } });
    return { after: { ...cycle }, before: { ...rules.cycle }, output: {} };
  },
  target: yearOf,
});
