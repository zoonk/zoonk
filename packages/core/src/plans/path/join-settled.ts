import { chapterKey } from "./chapter-turns";
import { type PathItem } from "./path-item";
import { type BuiltLesson } from "./place-path-stages";

function visitOf(item: BuiltLesson): string {
  return `${item.round}:${chapterKey(item)}`;
}

/**
 * A finished or skipped lesson keeps its place among its chapter's other lessons; one of a chapter
 * with nothing else to teach comes before its round's lessons.
 */
export function joinSettled({
  saved,
  settled,
  taught,
}: {
  saved: readonly PathItem[];
  settled: readonly BuiltLesson[];
  taught: readonly BuiltLesson[];
}): BuiltLesson[] {
  const places = new Map(saved.map((item, index) => [item.key, index]));
  const placeOf = (item: BuiltLesson) => places.get(item.key) ?? Infinity;
  const visits = new Set(taught.map((item) => visitOf(item)));
  const alone = settled.filter((item) => !visits.has(visitOf(item)));

  const lessons = [...alone, ...taught].toSorted((a, b) => a.round - b.round);

  for (const item of settled.filter((row) => visits.has(visitOf(row)))) {
    const isVisit = (row: BuiltLesson) => visitOf(row) === visitOf(item);
    const next = lessons.findIndex((row) => isVisit(row) && placeOf(row) > placeOf(item));
    const last = lessons.findLastIndex((row) => isVisit(row));

    lessons.splice(next === -1 ? last + 1 : next, 0, item);
  }

  return lessons;
}
