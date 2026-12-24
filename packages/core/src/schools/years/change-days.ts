import "server-only";
import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolDay, schoolDaySchema } from "../places/year-schema";
import { findSchoolPlace } from "../schools/school-place";
import { holdUnclosedYear, saveYearRules } from "./saved-year";

const MOST_DAYS = 120;
const MAX_TITLE = 80;

const yearOf = ({ yearId }: { yearId: string }) => ({ year: yearId });

function sameReach(a: SchoolDay, b: SchoolDay): boolean {
  return JSON.stringify(a.for?.toSorted()) === JSON.stringify(b.for?.toSorted());
}

/** A day has one answer for whether there's class, and as many events as the school wants. */
function replaces({ day, next }: { day: SchoolDay; next: SchoolDay }): boolean {
  return (
    day.date === next.date && next.kind !== "event" && day.kind !== "event" && sameReach(day, next)
  );
}

/** A storm, a strike, a Saturday that makes up for one, or something happening on a day with class. */
export const addSchoolDays = defineSchoolChange({
  alsoChanges: ["attendance", "teaching"],
  area: "classes",
  input: z
    .strictObject({
      for: schoolDaySchema.shape.for,
      from: z.iso.date(),
      kind: schoolDaySchema.shape.kind,
      title: z.string().trim().min(1).max(MAX_TITLE).optional(),
      to: z.iso.date(),
      yearId: uuidSchema(),
    })
    .refine(({ from, to }) => {
      const length = daysBetweenIsoDays({ from, to });
      return length >= 0 && length < MOST_DAYS;
    }, "The last day comes after the first"),
  name: "addSchoolDays",
  notOnPhone: "setup",
  output: z.object({ days: z.array(schoolDaySchema) }),
  run: async ({ db }, { for: reach, from, kind, title, to, yearId }) => {
    const { id, rules } = await holdUnclosedYear(db, yearId);

    if (from < rules.starts || (to > rules.ends && kind !== "make-up")) {
      return refuse("outsideYear");
    }

    const added = Array.from({ length: daysBetweenIsoDays({ from, to }) + 1 }, (_, index) => ({
      date: addIsoDays({ day: from, days: index }),
      for: reach,
      kind,
      title,
    }));

    const kept = rules.days.filter((day) => !added.some((next) => replaces({ day, next })));
    const days = [...kept, ...added];
    await saveYearRules(db, { id, rules: { ...rules, days } });

    return {
      after: { from, kind, title: title ?? null, to },
      before: null,
      output: { days: added },
    };
  },
  target: yearOf,
});

/** Takes back days the school added. The place's holidays aren't its own to remove. */
export const removeSchoolDays = defineSchoolChange({
  alsoChanges: ["attendance", "teaching"],
  area: "classes",
  input: z.strictObject({
    days: z.array(schoolDaySchema).min(1).max(MOST_DAYS),
    yearId: uuidSchema(),
  }),
  name: "removeSchoolDays",
  notOnPhone: "setup",
  output: z.object({ days: z.array(schoolDaySchema) }),
  run: async ({ db }, { days, yearId }) => {
    const { id, rules } = await holdUnclosedYear(db, yearId);

    const isRemoved = (day: SchoolDay) =>
      days.some(
        ({ date, kind, title, ...rest }) =>
          day.date === date &&
          day.kind === kind &&
          day.title === title &&
          sameReach(day, { date, kind, ...rest }),
      );

    const removed = rules.days.filter((day) => isRemoved(day));
    const kept = rules.days.filter((day) => !isRemoved(day));
    await saveYearRules(db, { id, rules: { ...rules, days: kept } });

    return {
      after: { days: [] },
      before: {
        days: removed.map(({ date, kind, title }) => ({ date, kind, title: title ?? null })),
      },
      output: { days: removed },
    };
  },
  target: yearOf,
});

/** A feast that follows the moon, once its date is announced. */
export const setHolidayDate = defineSchoolChange({
  alsoChanges: ["attendance", "teaching"],
  area: "classes",
  input: z.strictObject({ date: z.iso.date(), key: z.string(), yearId: uuidSchema() }),
  name: "setHolidayDate",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, school }, { date, key, yearId }) => {
    const { id, rules } = await holdUnclosedYear(db, yearId);
    const holiday = findSchoolPlace(school).holidays.find((one) => one.key === key);

    if (!holiday) {
      return refuse("notFound");
    }

    if (date < rules.starts || date > rules.ends) {
      return refuse("outsideYear");
    }

    await saveYearRules(db, {
      id,
      rules: {
        ...rules,
        holidays: [
          ...rules.holidays.filter((one) => one.key !== key),
          { date, key, name: holiday.name },
        ].toSorted((a, b) => a.date.localeCompare(b.date)),
        undatedHolidays: rules.undatedHolidays.filter((one) => one !== key),
      },
    });

    return {
      after: { date, key },
      before: { date: rules.holidays.find((one) => one.key === key)?.date ?? null, key },
      output: {},
    };
  },
  target: yearOf,
});
