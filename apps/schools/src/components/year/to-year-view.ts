import "server-only";
import { readName } from "@zoonk/core/schools/places/place-words";
import { type SavedYear, type YearView } from "./year-view";

/** The year with every name in the reader's language, which is all the screen draws. */
export function toYearView({ language, year }: { language: string; year: SavedYear }): YearView {
  const { calendars, languages, stages, terms, undated, ...rest } = year;
  const read = (name: Record<string, string>) => readName({ language, languages, name });

  return {
    ...rest,
    calendars: calendars.map(({ days, names, ...calendar }) => ({
      ...calendar,
      days: days.map(({ holiday, ...day }) => ({ ...day, holiday: holiday && read(holiday) })),
      name: new Intl.ListFormat(language, { type: "unit" }).format(
        names.map(({ name }) => read(name)),
      ),
    })),
    stages: stages.map(({ key, name }) => ({ key, name: read(name) })),
    terms: terms.map(({ name, ...term }) => ({ ...term, name: read(name) })),
    undated: undated.map(({ key, name }) => ({ key, name: read(name) })),
  };
}
