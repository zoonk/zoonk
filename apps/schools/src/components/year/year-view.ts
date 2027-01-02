import { type getSchoolYear } from "@zoonk/core/schools/years/get-years";

type Ready<Answer> =
  Extract<Answer, { status: "ready" }> extends { data: infer Data } ? Data : never;
export type SavedYear = Ready<Awaited<ReturnType<typeof getSchoolYear>>>;

type Calendar = SavedYear["calendars"][number];

/** One calendar with its names in the reader's language. */
export type YearCalendar = Omit<Calendar, "days" | "names"> & {
  days: (Omit<Calendar["days"][number], "holiday"> & { holiday: string | null })[];
  /** The stages or grades it's for. Empty when the whole school keeps it. */
  for: string[];
  /** Whose it is, when the school keeps more than one. */
  name: string;
};

export type YearView = Omit<
  SavedYear,
  "calendars" | "languages" | "stages" | "terms" | "undated"
> & {
  calendars: YearCalendar[];
  stages: { key: string; name: string }[];
  terms: { ends: string; key: string; name: string; starts: string }[];
  undated: { key: string; name: string }[];
};

export type OwnDay = YearView["ownDays"][number];
