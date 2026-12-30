import { normalizeString } from "@zoonk/utils/string";
import { type ExistingPlanItem } from "./plan-items";
import { type QueueUnit } from "./plan-units";

/** The home course and skills of each lesson whose title another one of the plan's has. */
export type SameTitleLinks = ReadonlyMap<string, readonly string[]>;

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
 * A title names one thing within a course, but not across them: textual inference in Portuguese
 * isn't textual inference in English. Two courses' lessons also have to teach the same skill. In a
 * situation, "Suggest a time" teaches that situation's own lines.
 */
export function withoutRepeatedLessons({
  kept,
  sameTitleLinks,
  situations,
  units,
}: {
  kept: readonly ExistingPlanItem[];
  sameTitleLinks: SameTitleLinks;
  situations: ReadonlySet<string>;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const listKeys = (lessonId: string, title: string) =>
    (sameTitleLinks.get(lessonId) ?? []).map((linkId) => `${linkId}:${normalizeString(title)}`);

  const heldBy = new Map(
    kept.flatMap(({ lessonId, titleSnapshot }) =>
      lessonId ? listKeys(lessonId, titleSnapshot).map((key) => [key, lessonId] as const) : [],
    ),
  );

  return units.filter(({ chapterId, lessonId, title }) => {
    const keys = lessonId && !situations.has(chapterId ?? "") ? listKeys(lessonId, title) : [];

    if (keys.some((key) => heldBy.has(key) && heldBy.get(key) !== lessonId)) {
      return false;
    }

    keys.forEach((key) => heldBy.set(key, lessonId ?? ""));
    return true;
  });
}
