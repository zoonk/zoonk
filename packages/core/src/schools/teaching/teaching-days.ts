import { DEFAULT_LOCALE, getContentLocale } from "@zoonk/utils/locale";
import { type ListedItem } from "../library/library-contract";
import { type ClassTime, type PlannedClass, type TeachingTrack } from "./list-teaching";
import { listLeft, suggestPlans } from "./suggest-plans";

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

/** What comes next for a class. `time` is null in one nobody gave a timetable, where any day would be made up. */
export type NextItem = { item: ListedItem; time: ClassTime | null };

export function listNextItems({
  items,
  track,
}: {
  items: readonly ListedItem[];
  track: Pick<TeachingTrack, "isOver" | "isTimed" | "planned" | "taughtItemIds" | "times">;
}): NextItem[] {
  if (track.isOver) {
    return [];
  }

  if (track.isTimed) {
    return listSuggestions({ items, track });
  }

  const { planned, taughtItemIds } = track;
  const left = new Set(listLeft({ itemIds: items.map(({ id }) => id), planned, taughtItemIds }));
  return items.filter(({ id }) => left.has(id)).map((item) => ({ item, time: null }));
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
