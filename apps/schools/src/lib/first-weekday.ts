import { DAYS_PER_WEEK } from "@zoonk/utils/date";

type WeekLocale = Intl.Locale & { getWeekInfo?: () => { firstDay: number } };

/** Sunday is 0. A language's own way to start its week. */
export function getFirstWeekday(locale: string): number {
  const { firstDay } = (new Intl.Locale(locale) as WeekLocale).getWeekInfo?.() ?? { firstDay: 1 };
  return firstDay % DAYS_PER_WEEK;
}
