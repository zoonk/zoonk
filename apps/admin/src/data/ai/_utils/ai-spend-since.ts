import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { connection } from "next/server";

export async function getAiSpendSince(days: number): Promise<Date> {
  await connection();
  return new Date(Date.now() - days * MS_PER_DAY);
}

/** The instant this calendar month began in `timeZone`, the staff zone. */
export async function getAiSpendMonthStart(timeZone: string): Promise<Date> {
  await connection();
  const today = getDateInTimeZone({ date: new Date(), timeZone });
  const firstDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  return getStartOfLocalDay({ localDate: firstDay, timeZone });
}
