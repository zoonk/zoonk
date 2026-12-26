import { MS_PER_DAY } from "@zoonk/utils/date";

export function daysAgo(days: number) {
  return new Date(Date.now() - days * MS_PER_DAY);
}
