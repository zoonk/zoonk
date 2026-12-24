import { type TeamsCompany } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

/** The day it is where the company is, which is the day its counts are of. */
export function getCompanyDay({ timeZone }: Pick<TeamsCompany, "timeZone">, now: Date): Date {
  return getDateInTimeZone({ date: now, timeZone });
}

export function toIsoDay(day: Date): string {
  return day.toISOString().slice(0, "YYYY-MM-DD".length);
}
