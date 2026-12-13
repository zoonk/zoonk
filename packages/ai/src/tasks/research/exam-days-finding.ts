const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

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

/** A day the calendar has: "2027-02-30" parses, but reads back as March 2. */
function isRealDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00.000Z`);

  return (
    ISO_DATE_PATTERN.test(date) &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().startsWith(date)
  );
}

function cleanDays(dates: FoundDay[]): FoundDay[] {
  const real = dates
    .filter((day) => isRealDate(day.date) && day.passage.trim().length > 0)
    .map((day) => ({ date: day.date, label: day.label.trim(), passage: day.passage.trim() }))
    .toSorted((first, second) => first.date.localeCompare(second.date));

  return real.filter((day, index) => real.findIndex((other) => other.date === day.date) === index);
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

  if (dates.length === 0 || !url || !URL.canParse(url) || !isSearched(url)) {
    return UNKNOWN;
  }

  return {
    dates,
    oneDatePerCandidate: raw.oneDatePerCandidate,
    source: { title: raw.sourceTitle?.trim() || null, url },
    status: raw.status,
  };
}
