import { type TeamsCompany, type TeamsPerson } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { latest } from "../../work/_utils/days";

type Placed = {
  company: Pick<TeamsCompany, "timeZone">;
  now: Date;
  person: Pick<TeamsPerson, "timeZone">;
};

/** Where the company is, which is the day of its counts and of every record. */
export function getCompanyDay({ timeZone }: Pick<TeamsCompany, "timeZone">, now: Date): Date {
  return getDateInTimeZone({ date: now, timeZone });
}

/** Where somebody is, by their own browser: for what we write to them, never for a record. */
export function getPersonDay({ company, now, person }: Placed): Date {
  return getDateInTimeZone({ date: now, timeZone: person.timeZone ?? company.timeZone });
}

/** The last day a paper they send can be from. It may be tomorrow already where they are. */
export function getLastDayReached({ company, now, person }: Placed): Date {
  return latest(getCompanyDay(company, now), getPersonDay({ company, now, person }));
}

export function toIsoDay(day: Date): string {
  return day.toISOString().slice(0, "YYYY-MM-DD".length);
}
