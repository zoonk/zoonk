import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DEFAULT_LOCALE, getContentLocale } from "@zoonk/utils/locale";
import { type ListedItem } from "../library/shared-items";
import { getWeekday } from "../places/date-rules";
import { type ClassTime, type PlannedClass, type TeachingTrack } from "./list-teaching";
import { suggestPlans } from "./suggest-plans";

const DAYS_IN_WEEK = 7;

/** The language a school's classes are taught in, as our content names it. */
export function getTeachingLanguage(languages: readonly string[]): string {
  return getContentLocale(languages[0] ?? "") ?? DEFAULT_LOCALE;
}

export type Suggestion = { item: ListedItem; time: ClassTime };

/** What a class would do next: its curriculum's items on the times nobody planned. */
export function listSuggestions({
  items,
  track: { planned, taughtItemIds, times },
}: {
  items: readonly ListedItem[];
  track: Pick<TeachingTrack, "planned" | "taughtItemIds" | "times">;
}): Suggestion[] {
  const ahead = times.filter(({ isOver }) => !isOver);
  const byId = new Map(items.map((item) => [item.id, item]));

  return suggestPlans({
    itemIds: items.map(({ id }) => id),
    planned,
    taughtItemIds,
    times: ahead,
  }).flatMap(({ day, itemId, slot }) => {
    const item = byId.get(itemId);
    const time = ahead.find((one) => one.day === day && one.slot === slot);
    return item && time ? [{ item, time }] : [];
  });
}

/** The next time a class is free, which is where a new plan goes. */
export function findFreeTime({
  planned,
  times,
}: {
  planned: readonly Pick<PlannedClass, "day" | "itemIds" | "slot">[];
  times: readonly ClassTime[];
}): ClassTime | null {
  return (
    times.find(
      ({ day, isOver, slot }) =>
        !isOver &&
        !planned.some((one) => one.itemIds.length > 0 && one.day === day && one.slot === slot),
    ) ?? null
  );
}

/** The seven days of the week a day is in, by the first day of the week where it's read. */
export function listWeekDays({
  day,
  firstWeekday,
}: {
  day: string;
  /** From 1 for Monday to 7. */
  firstWeekday: number;
}): string[] {
  const back = (getWeekday(day) - firstWeekday + DAYS_IN_WEEK) % DAYS_IN_WEEK;

  return Array.from({ length: DAYS_IN_WEEK }, (_, index) =>
    addIsoDays({ day, days: index - back }),
  );
}
