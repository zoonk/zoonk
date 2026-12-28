import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";

/** While most of its days are still to come, a test nobody gave yet is only a test that's coming. */
export function isHalfOver({
  firstDay,
  lastDay,
  today,
}: {
  firstDay: string;
  lastDay: string;
  today: string;
}): boolean {
  const days = daysBetweenIsoDays({ from: firstDay, to: lastDay });
  return today >= addIsoDays({ day: firstDay, days: Math.ceil(days / 2) });
}
