import { addIsoDays } from "@zoonk/utils/calendar-day";

export const MAX_PLAN_DAYS = 3650;

export function getTargetDateBounds(today: string): { max: string; min: string } {
  return {
    max: addIsoDays({ day: today, days: MAX_PLAN_DAYS }),
    min: addIsoDays({ day: today, days: 1 }),
  };
}
