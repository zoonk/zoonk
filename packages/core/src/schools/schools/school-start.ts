import { eq, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type Place, findPlace } from "../places/find-place";
import { isForGrownUps } from "../places/grown-ups";
import { openYear } from "../places/open-year";
import { localizedSchema } from "../places/place-schema";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { findOrOpenYear, findYearFor } from "../years/first-year";
import { findSchoolPlace } from "./school-place";
import { readSchoolSettings } from "./school-settings";

const MAX_TEXT = 120;
const MAX_TERMS = 12;
const onSchool = z.strictObject({ schoolId: uuidSchema() });
const target = ({ schoolId }: { schoolId: string }) => ({ school: schoolId });

const namedSchema = z.object({ key: z.string(), name: localizedSchema });

const scaleSchema = z.object({
  /** As people there say them: "A" to "F", best first, and "0" to "10", whichever end is better. */
  from: localizedSchema,
  to: localizedSchema,
});

const startSchema = z.object({
  /** Every grade the place has, for choosing which ones the school teaches. None at a university. */
  allGrades: z.array(namedSchema),
  /** The official ones its subjects follow, by name. Empty where none is ready. */
  curricula: z.array(z.string()),
  ends: z.string(),
  grades: z.array(namedSchema),
  /** True once someone said this is how the school works, which opens its year. */
  isDone: z.boolean(),
  kind: z.enum(["network", "school", "solo"]),
  languages: z.array(z.string()),
  name: z.string(),
  place: z.string(),
  /** False when nobody read this place's own rules yet, so these are the usual ones. */
  prepared: z.boolean(),
  scale: scaleSchema.nullable(),
  starts: z.string(),
  terms: z.number(),
  town: z.string().nullable(),
});

export type SchoolStart = z.output<typeof startSchema>;

function same(text: string) {
  return { en: text };
}

/** The scale of the oldest grades, which is the one people mean by "our marks". */
function readScale(scales: Place["scales"]): z.input<typeof scaleSchema> | null {
  const scale = scales.findLast(({ kind }) => kind !== "comment");

  if (!scale || scale.kind === "comment") {
    return null;
  }

  if (scale.kind === "levels") {
    const [first, last] = [scale.levels[0], scale.levels.at(-1)];
    return first && last ? { from: last.label, to: first.label } : null;
  }

  const [best, worst] = [scale.bands?.[0], scale.bands?.at(-1)];

  return best && worst
    ? { from: same(best.label), to: same(worst.label) }
    : { from: same(String(scale.min)), to: same(String(scale.max)) };
}

async function readRules({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<{ isDone: boolean; rules: YearRules }> {
  const year = await db.query.schoolYears.findFirst({
    columns: { rules: true },
    orderBy: { startsOn: "desc" },
    where: { state: "open" },
  });

  const today = getSchoolDay({ now, timeZone: school.timeZone }).toISOString().slice(0, 10);

  return year
    ? { isDone: true, rules: yearRulesSchema.parse(year.rules) }
    : { isDone: false, rules: findYearFor({ day: today, ...school }) ?? refuse("rules") };
}

export const seeSchoolStart = defineSchoolRead({
  area: "settings",
  input: onSchool,
  name: "seeSchoolStart",
  output: startSchema,
  run: async ({ db, now, school }) => {
    const { isDone, rules } = await readRules({ db, now, school });
    const official = findPlace({ code: school.place });

    const frameworks = await db.query.curriculumFrameworks.findMany({
      columns: { name: true },
      where: { publisherId: { in: rules.curricula.map(({ framework }) => framework) } },
    });

    const { town } = foundRow(
      await db.query.schools.findFirst({ columns: { town: true }, where: { id: school.id } }),
    );

    return {
      allGrades: isForGrownUps(rules) ? [] : official.stages.flatMap(({ grades }) => grades),
      curricula: [...new Set(frameworks.map(({ name }) => name))].toSorted((a, b) =>
        a.localeCompare(b),
      ),
      ends: rules.ends,
      grades: rules.stages.flatMap(({ grades }) => grades),
      isDone,
      kind: school.kind,
      languages: rules.languages,
      name: school.name,
      place: school.place,
      prepared: official.prepared,
      scale: readScale(rules.scales),
      starts: rules.starts,
      terms: rules.terms.length,
      town,
    };
  },
  target,
});

/** The grades from the first one to the last, in the place's own stages. */
function cutStages(stages: Place["stages"], { first, last }: { first: string; last: string }) {
  const keys = stages.flatMap(({ grades }) => grades.map(({ key }) => key));
  const [from, to] = [keys.indexOf(first), keys.indexOf(last)];

  if (from === -1 || to < from) {
    return refuse("grades");
  }

  const kept = new Set(keys.slice(from, to + 1));

  return stages.flatMap((stage) => {
    const grades = stage.grades.filter(({ key }) => kept.has(key));
    return grades.length > 0 ? [{ ...stage, grades }] : [];
  });
}

function toDateRule(day: string) {
  const [, month, date] = day.split("-").map(Number);
  return { day: date ?? 1, month: month ?? 1 };
}

/** What only the school knows, before its first year opens. After that, its settings change it. */
export const changeSchoolStart = defineSchoolChange({
  area: "settings",
  input: onSchool.extend({
    dates: z.strictObject({ ends: z.iso.date(), starts: z.iso.date() }).optional(),
    grades: z.strictObject({ first: z.string(), last: z.string() }).optional(),
    name: z.string().trim().min(1).max(MAX_TEXT).optional(),
    terms: z.int().min(1).max(MAX_TERMS).optional(),
    town: z.string().trim().min(1).max(MAX_TEXT).optional(),
  }),
  name: "changeSchoolStart",
  output: z.object({}),
  run: async ({ db, school }, { dates, grades, name, terms, town }) => {
    if (
      (dates ?? grades ?? terms) &&
      (await db.$count(tables.schoolYears, eq(tables.schoolYears.state, "open")))
    ) {
      return refuse("yearIsOpen");
    }

    const official = findPlace({ code: school.place });
    const [usualTerm] = findSchoolPlace(school).terms;

    const changes = {
      ...school.settings.place,
      ...(dates && { year: { ends: toDateRule(dates.ends), starts: toDateRule(dates.starts) } }),
      ...(grades && { stages: cutStages(official.stages, grades) }),
      ...(terms &&
        usualTerm && {
          terms: [
            official.terms.find(({ count }) => count === terms) ?? {
              count: terms,
              key: `${terms}`,
              name: usualTerm.name,
            },
          ],
        }),
    };

    // Its months and days are every year's, and which year they were typed for is only the first one's.
    const firstYear = dates
      ? Number(dates.starts.slice(0, "YYYY".length))
      : school.settings.firstYear;

    const opened = openYear({
      changes,
      code: school.place,
      year: firstYear ?? new Date().getUTCFullYear(),
    });

    if (!opened.ok) {
      return refuse(opened.broken.length > 0 ? "underTheLaw" : "dates");
    }

    const before = foundRow(
      await db.query.schools.findFirst({
        columns: { name: true, settings: true, town: true },
        where: { id: school.id },
      }),
    );

    const settings = { ...readSchoolSettings(before.settings), firstYear, place: changes };

    foundRow(
      await db
        .update(tables.schools)
        .set({ name, settings, town })
        .where(eq(tables.schools.id, school.id))
        .returning({ id: tables.schools.id }),
    );

    return {
      after: {
        dates: dates ?? null,
        grades: grades ?? null,
        name: name ?? before.name,
        terms: terms ?? null,
        town: town ?? before.town,
      },
      before: { name: before.name, town: before.town },
      output: {},
    };
  },
  target,
});

/** "Looks right": opens the school's first year with these rules. */
export const openFirstYear = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "settings",
  input: onSchool,
  name: "openFirstYear",
  output: z.object({}),
  run: async ({ db, now, school }) => {
    const { id } = await findOrOpenYear({ db, now, school });

    const { endsOn, name, startsOn } = foundRow(
      await db.query.schoolYears.findFirst({ where: { id } }),
    );

    return {
      after: { ends: toIsoDay(endsOn), name, starts: toIsoDay(startsOn) },
      before: null,
      output: {},
    };
  },
  target,
});
