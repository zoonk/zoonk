import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getSchoolDay } from "../access/school-day";
import { type YearRules } from "../places/year-schema";

/** Whether a year's last term began, from when the next one is prepared. */
export function isInLastTerm({
  now,
  rules: { starts, terms },
  timeZone,
}: {
  now: Date;
  rules: Pick<YearRules, "starts" | "terms">;
  timeZone: string;
}): boolean {
  return (terms.at(-1)?.starts ?? starts) <= toIsoDay(getSchoolDay({ now, timeZone }));
}
