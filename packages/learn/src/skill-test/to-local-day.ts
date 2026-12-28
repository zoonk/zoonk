import { getDateInTimeZone, getLocalTimeZone } from "@zoonk/utils/time-zone";

const DAY_LENGTH = 10;

export function toLocalDay(instant: string) {
  return getDateInTimeZone({ date: new Date(instant), timeZone: getLocalTimeZone() })
    .toISOString()
    .slice(0, DAY_LENGTH);
}
