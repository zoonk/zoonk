import { normalizeString } from "@zoonk/utils/string";
import { type ExistingPlanItem } from "./plan-items";
import { type QueueUnit } from "./plan-units";

/** The skills each lesson teaches, for the lessons whose title another one of the plan's has. */
export type SameTitleSkills = ReadonlyMap<string, readonly string[]>;

export function listSameTitleLessons(
  lessons: readonly { lessonId: string; title: string }[],
): string[] {
  const byTitle = Map.groupBy(lessons, (lesson) => normalizeString(lesson.title));

  return [...byTitle.values()].flatMap((group) => {
    const ids = [...new Set(group.map((lesson) => lesson.lessonId))];
    return ids.length > 1 ? ids : [];
  });
}

/**
 * Two courses can each have a lesson on the same thing. A shared title alone doesn't make it one:
 * textual inference in Portuguese isn't textual inference in English.
 */
export function withoutRepeatedLessons({
  kept,
  sameTitleSkills,
  units,
}: {
  kept: readonly ExistingPlanItem[];
  sameTitleSkills: SameTitleSkills;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const listTaught = (lessonId: string, title: string) =>
    (sameTitleSkills.get(lessonId) ?? []).map((skillId) => `${skillId}:${normalizeString(title)}`);

  const taughtBy = new Map(
    kept.flatMap(({ lessonId, titleSnapshot }) =>
      lessonId ? listTaught(lessonId, titleSnapshot).map((key) => [key, lessonId] as const) : [],
    ),
  );

  return units.filter(({ lessonId, title }) => {
    const taught = lessonId ? listTaught(lessonId, title) : [];

    if (taught.some((key) => taughtBy.has(key) && taughtBy.get(key) !== lessonId)) {
      return false;
    }

    taught.forEach((key) => taughtBy.set(key, lessonId ?? ""));
    return true;
  });
}
