import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type PeopleDb } from "../../access/company-db";

/** The day it is where the company is, which its days are read against. */
export async function readToday(db: PeopleDb, now: Date): Promise<Date> {
  const { timeZone } = await db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } });
  return getDateInTimeZone({ date: now, timeZone });
}
