import "server-only";
import { nameGrades } from "@/lib/name-grades";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type SavedYear, type YearView } from "./year-view";

/** The year with every name in the reader's language, which is all the screen draws. */
export function toYearView({ language, year }: { language: string; year: SavedYear }): YearView {
  const { calendars, languages, stages, terms, undated, ...rest } = year;
  const read = (name: Record<string, string>) => readName({ language, languages, name });

  const every = stages.map(({ key, name }) => ({ key, name: read(name) }));

  /** Whole stages in a row are "Nursery – Middle school". A rule that splits a stage names its grades. */
  function nameCalendar(names: SavedYear["calendars"][number]["names"]): string {
    const keys = names.map(({ key }) => key);

    return keys.every((key) => every.some((stage) => stage.key === key))
      ? nameGrades({ every, grades: keys, locale: language })
      : new Intl.ListFormat(language, { type: "unit" }).format(names.map(({ name }) => read(name)));
  }

  return {
    ...rest,
    calendars: calendars.map(({ days, names, ...calendar }) => ({
      ...calendar,
      days: days.map(({ holiday, ...day }) => ({ ...day, holiday: holiday && read(holiday) })),
      for: names.map(({ key }) => key),
      name: nameCalendar(names),
    })),
    stages: every,
    terms: terms.map(({ name, ...term }) => ({ ...term, name: read(name) })),
    undated: undated.map(({ key, name }) => ({ key, name: read(name) })),
  };
}
