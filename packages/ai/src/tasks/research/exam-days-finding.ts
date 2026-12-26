import { isCalendarDate } from "@zoonk/utils/date";
import { uniqueBy } from "@zoonk/utils/unique-by";

export type ExamDaysStatus = "draft" | "lastSitting" | "official";

type FoundDay = { date: string; label: string; passage: string };

export type RawExamDaysFinding = {
  dates: FoundDay[];
  oneDatePerCandidate: boolean;
  sourceTitle: string | null;
  sourceUrl: string | null;
  status: ExamDaysStatus | "unknown";
};

export type ExamDaysFinding =
  | {
      dates: FoundDay[];
      /** Each day is the whole exam and a candidate sits one, however close the days are. */
      oneDatePerCandidate: boolean;
      source: { title: string | null; url: string };
      status: ExamDaysStatus;
    }
  | { dates: []; source: null; status: "unknown" };

const UNKNOWN: ExamDaysFinding = { dates: [], source: null, status: "unknown" };

function cleanDays(dates: FoundDay[]): FoundDay[] {
  const real = dates
    .filter((day) => isCalendarDate(day.date) && day.passage.trim().length > 0)
    .map((day) => ({ date: day.date, label: day.label.trim(), passage: day.passage.trim() }))
    .toSorted((first, second) => first.date.localeCompare(second.date));

  return uniqueBy(real, (day) => day.date);
}

/** Days with a quote, from a page a search returned; whether the page says them is core's check. */
export function toExamDaysFinding({
  isSearched,
  raw,
}: {
  /** An address on a site the search didn't return was invented. */
  isSearched: (url: string) => boolean;
  raw: RawExamDaysFinding;
}): ExamDaysFinding {
  if (raw.status === "unknown") {
    return UNKNOWN;
  }

  const dates = cleanDays(raw.dates);
  const url = raw.sourceUrl?.trim();

  if (dates.length === 0 || !url || !isSearched(url)) {
    return UNKNOWN;
  }

  return {
    dates,
    oneDatePerCandidate: raw.oneDatePerCandidate,
    source: { title: raw.sourceTitle?.trim() || null, url },
    status: raw.status,
  };
}
