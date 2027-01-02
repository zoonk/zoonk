import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { byClassName } from "../classes/class-order";
import { buildCalendar } from "../places/calendar";
import { matchTermChoice } from "../places/open-year";
import { type Localized, type Stage, cycleSchema, localizedSchema } from "../places/place-schema";
import { countTerms, getWords } from "../places/place-words";
import { ruleFor } from "../places/rule-for";
import { type YearRules, schoolDaySchema } from "../places/year-schema";
import { findSchoolPlace } from "../schools/school-place";
import { countSchoolYear } from "./count-year";
import { pickCurrentYear } from "./current-year";
import { isInLastTerm } from "./last-term";
import { readYear } from "./saved-year";

const stateSchema = z.enum(["draft", "open", "closed"]);

/** Every year of a school, the first one first, and the one it's in. */
export const listSchoolYears = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listSchoolYears",
  output: z.object({
    currentId: z.string().nullable(),
    years: z.array(z.object({ id: z.string(), name: z.string(), state: stateSchema })),
  }),
  run: async ({ db, now, school }) => {
    const years = await db.query.schoolYears.findMany({
      columns: { rules: false },
      orderBy: { startsOn: "asc" },
    });

    const day = getSchoolDay({ now, timeZone: school.timeZone });
    return { currentId: pickCurrentYear({ day, years })?.id ?? null, years };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const countSchema = z.object({
  daysToMakeUp: z.number(),
  have: z.number(),
  /** The place's law asks for it, and not the school itself. */
  isLaw: z.boolean(),
  need: z.number(),
  unit: z.enum(["days", "hours", "minutes", "sessions"]),
});

const calendarSchema = z.object({
  classDays: z.number(),
  counts: z.array(countSchema),
  days: z.array(
    z.object({
      date: z.string(),
      events: z.array(z.string()),
      holiday: localizedSchema.nullable(),
      kind: z.enum(["class", "holiday", "make-up", "no-class", "weekend"]),
      title: z.string().nullable(),
    }),
  ),
  minutesADay: z.number().nullable(),
  /** The stages or grades that keep this calendar. Empty when the whole school does. */
  names: z.array(z.object({ key: z.string(), name: localizedSchema })),
});

type StageCalendar = Omit<z.infer<typeof calendarSchema>, "names">;

function toCalendar({ grade, rules }: { grade: string; rules: YearRules }): StageCalendar {
  const days = buildCalendar({ grade, rules });

  return {
    classDays: days.filter(({ kind }) => kind === "class" || kind === "make-up").length,
    counts: countSchoolYear({ grade, rules }).map(({ source, ...count }) => ({
      ...count,
      isLaw: source !== null,
    })),
    days,
    minutesADay: ruleFor({ grade, rules: rules.dayLength, stages: rules.stages })?.minutes ?? null,
  };
}

/** A whole stage by its own name, else the grades of it that are in. */
function nameGrades({
  grades,
  stages,
}: {
  grades: Set<string>;
  stages: YearRules["stages"];
}): { key: string; name: Localized }[] {
  return stages.flatMap((stage): { key: string; name: Localized }[] => {
    const inside = stage.grades.filter(({ key }) => grades.has(key));
    return inside.length === stage.grades.length ? [stage] : inside;
  });
}

/** One calendar for each group of grades that share it, since a rule can reach only some of them. */
function listCalendars(rules: YearRules): z.infer<typeof calendarSchema>[] {
  const every = rules.stages
    .flatMap(({ grades }) => grades)
    .map(({ key }) => ({ calendar: toCalendar({ grade: key, rules }), key }));

  const alike = [...Map.groupBy(every, ({ calendar }) => JSON.stringify(calendar)).values()];

  return alike.flatMap((group) => {
    const [first] = group;
    const grades = new Set(group.map(({ key }) => key));
    const names = alike.length === 1 ? [] : nameGrades({ grades, stages: rules.stages });
    return first ? [{ ...first.calendar, names }] : [];
  });
}

/** Classes with somebody whose year has no result written down yet. */
async function listOpenClasses({ db, id, stages }: { db: SchoolsDb; id: string; stages: Stage[] }) {
  const isDone = { classSubjectId: { isNull: true }, closedAt: { isNotNull: true } } as const;

  const order = stages.flatMap(({ grades }) => grades.map(({ key }) => key));
  const placeOf = ({ gradeKeys: [first = ""] }: { gradeKeys: string[] }) => order.indexOf(first);

  return db.query.schoolClasses
    .findMany({
      columns: { gradeKeys: true, id: true, name: true },
      where: {
        enrollments: {
          NOT: { results: { ...isDone, termKey: { isNull: true } } },
          endsOn: { isNull: true },
          kind: "main",
        },
        yearId: id,
      },
    })
    .then((classes) =>
      classes.toSorted((a, b) => placeOf(a) - placeOf(b) || byClassName(a.name, b.name)),
    );
}

/** A year at a glance, with what the law asks counted for each stage. */
export const seeSchoolYear = defineSchoolRead({
  area: "classes",
  input: z.strictObject({
    /** For the place's own words, such as "2 semesters". */
    language: z.string().min(2).default(DEFAULT_LOCALE),
    yearId: uuidSchema(),
  }),
  name: "seeSchoolYear",
  output: z.object({
    calendars: z.array(calendarSchema),
    cycle: cycleSchema,
    ends: z.string(),
    id: z.string(),
    /** Its last term began, so what comes after it can be prepared. */
    isEnding: z.boolean(),
    languages: z.array(z.string()),
    name: z.string(),
    /** Once it's over: the classes whose marks nobody closed yet, for whoever sees them. */
    openClasses: z.array(z.object({ id: z.string(), name: z.string() })),
    ownDays: z.array(schoolDaySchema),
    /** The ways this place splits a year, and the one this year uses. */
    splits: z.array(z.object({ isUsed: z.boolean(), key: z.string(), name: z.string() })),
    stages: z.array(z.object({ key: z.string(), name: localizedSchema })),
    starts: z.string(),
    state: stateSchema,
    terms: z.array(
      z.object({ ends: z.string(), key: z.string(), name: localizedSchema, starts: z.string() }),
    ),
    /** Holidays whose date this place hasn't announced yet. */
    undated: z.array(z.object({ key: z.string(), name: localizedSchema })),
  }),
  run: async ({ db, may, now, school, target }, { language }) => {
    const { id, name, rules, state } = await readYear(db, target.id);
    const place = findSchoolPlace(school);
    const used = matchTermChoice({ place, rules });
    const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));
    const isOver = state === "open" && rules.ends < today;

    return {
      calendars: listCalendars(rules),
      cycle: rules.cycle,
      ends: rules.ends,
      id,
      isEnding: isInLastTerm({ now, rules, timeZone: school.timeZone }),
      languages: rules.languages,
      name,
      openClasses:
        isOver && may("see", "marks")
          ? await listOpenClasses({ db, id, stages: rules.stages })
          : [],
      ownDays: rules.days.toSorted((a, b) => a.date.localeCompare(b.date)),
      splits: place.terms.map((choice) => ({
        isUsed: choice.key === used?.key,
        key: choice.key,
        name: countTerms({
          count: choice.count,
          language,
          words: getWords({ language, place: { terms: [choice], words: place.words } }),
        }),
      })),
      stages: rules.stages,
      starts: rules.starts,
      state,
      terms: rules.terms,
      undated: place.holidays.filter(({ key }) => rules.undatedHolidays.includes(key)),
    };
  },
  target: ({ yearId }) => ({ year: yearId }),
});
