import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";

export async function getAiSpendSince(days: number): Promise<Date> {
  const now = await getRequestInstant();
  return new Date(now.getTime() - days * MS_PER_DAY);
}

/** The instant this calendar month began in `timeZone`, the staff zone. */
export async function getAiSpendMonthStart(timeZone: string): Promise<Date> {
  const today = getDateInTimeZone({ date: await getRequestInstant(), timeZone });
  const firstDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  return getStartOfLocalDay({ localDate: firstDay, timeZone });
}
