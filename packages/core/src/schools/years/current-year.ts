import { type SchoolYearState } from "@zoonk/db";

type YearDates = { endsOn: Date; startsOn: Date; state: SchoolYearState };

/**
 * The year a school is in on a day. Between two, it's the one that's still open: marks of the last one are
 * finished after its last day. Then the next one to start, then the last one that closed.
 */
export function pickCurrentYear<Year extends YearDates>({
  day,
  years,
}: {
  day: Date;
  years: readonly Year[];
}): Year | null {
  const byStart = years.toSorted((a, b) => a.startsOn.getTime() - b.startsOn.getTime());
  const open = byStart.filter(({ state }) => state === "open");
  const now = open.findLast(({ endsOn, startsOn }) => startsOn <= day && day <= endsOn);

  return (
    now ??
    open.findLast(({ startsOn }) => startsOn <= day) ??
    open[0] ??
    byStart.findLast(({ state }) => state === "closed") ??
    byStart[0] ??
    null
  );
}
