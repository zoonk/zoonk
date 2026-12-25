import { normalizeString } from "@zoonk/utils/string";
import { type ExistingPlanItem } from "./plan-items";
import { type QueueUnit } from "./plan-units";

export function withoutRepeatedTitles({
  kept,
  units,
}: {
  kept: readonly ExistingPlanItem[];
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const keptTitles = new Map(
    kept.flatMap((item) =>
      item.lessonId ? [[normalizeString(item.titleSnapshot), item.lessonId] as const] : [],
    ),
  );

  const pending = units.filter((unit) => {
    const lessonId = keptTitles.get(normalizeString(unit.title));
    return !unit.lessonId || !lessonId || lessonId === unit.lessonId;
  });

  const titles = pending.map((unit) => (unit.lessonId ? normalizeString(unit.title) : null));

  const firstIndex = titles.reduce(
    (first, title, index) => (title === null || first.has(title) ? first : first.set(title, index)),
    new Map<string, number>(),
  );

  return pending.filter((_, index) => {
    const title = titles[index];
    return !title || firstIndex.get(title) === index;
  });
}
