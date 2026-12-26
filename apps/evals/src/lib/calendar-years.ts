/**
 * A year from 1900 to 2099, never part of a longer number or an amount of money ("$2000"), or a
 * whole numeric date, whose year may have two digits ("30/11/26", "30.11.2026").
 */
const CALENDAR_YEAR =
  /(?<![\d.,]|\$\s?)(?:19|20)\d{2}(?!\d|[.,]\d)|(?<![\d./-])\d{1,2}(?<separator>[./-])\d{1,2}\k<separator>(?:\d{4}|\d{2})(?![\d./-]*\d)/gu;

/** For cases whose dates are all invented: a lesson is read for years, so a year in one goes stale. */
export function getCalendarYearProblem(output: string): string | null {
  const years = [...new Set(output.match(CALENDAR_YEAR))];

  return years.length > 0
    ? `Dates an invented case with a calendar year: ${years.join(", ")}.`
    : null;
}
