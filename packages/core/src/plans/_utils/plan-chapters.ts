import "server-only";
import { db } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { IS_READING_LESSON } from "../../library/language/reading/reading-lesson-identity";
import { chapterKey } from "../path/chapter-turns";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { loadPassedChapters } from "./passed-chapters";
import { type PlanContext } from "./plan-context";
import { loadChapterTitles } from "./plan-view";

/**
 * `ahead`: with lessons to do, in path order. `easier`: from before where the learner
 * started, so not in their plan. `leftOut`: taken out by the learner.
 */
export type PlanChapter = {
  chapterId: string | null;
  /** From before where the learner started, so a move names it: one ahead can teach its topics. */
  passed: boolean;
  place: "ahead" | "easier" | "leftOut";
  skillIds: string[];
  title: string;
};

type Item = PlanContext["items"][number];

/** A chapter with only its reading lesson left has nothing a learner can move. */
async function withoutReadingLessons(items: readonly Item[]): Promise<Item[]> {
  const reading = await db.query.lessons.findMany({
    columns: { id: true },
    where: { ...IS_READING_LESSON, id: { in: items.flatMap((item) => item.lessonId ?? []) } },
  });

  const ids = new Set(reading.map((lesson) => lesson.id));
  return items.filter((item) => !ids.has(item.lessonId ?? ""));
}

function groupChapters(items: readonly Item[]) {
  return Map.groupBy(items, (item) => chapterKey({ ...item, key: item.id }));
}

/** The chapters a language learner can name: what their buddy sees and what a move finds. */
export async function listPlanChapters({
  goal,
  items,
  state: { graph, settings },
}: Pick<PlanContext, "goal" | "items" | "state">): Promise<PlanChapter[]> {
  const open = items.filter(
    (item) => LEARN_KINDS.has(item.kind) && (item.status === "todo" || item.status === "skipped"),
  );

  const lessons = await withoutReadingLessons(open);
  const ahead = groupChapters(lessons.filter((item) => item.status === "todo"));
  const skipped = groupChapters(lessons.filter((item) => item.status === "skipped"));

  const [titles, { beforeIds, passed }] = await Promise.all([
    loadChapterTitles([...new Set(lessons.flatMap((item) => item.chapterId ?? []))]),
    loadPassedChapters({ goal, graph, items, settings }),
  ]);

  const passedIds = new Set(passed.map((chapter) => chapter.chapterId));

  const leftOut = [...skipped].filter(
    ([key, [first]]) => !ahead.has(key) && !(first?.chapterId && passedIds.has(first.chapterId)),
  );

  const toChapter =
    (place: "ahead" | "leftOut") =>
    ([, rows]: [string, Item[]]): PlanChapter[] => {
      const skillIds = [...new Set(rows.flatMap((item) => item.skillId ?? []))];
      const [first] = rows;

      return first && skillIds.length > 0
        ? [
            {
              chapterId: first.chapterId,
              passed: beforeIds.has(first.chapterId ?? ""),
              place,
              skillIds,
              title: titles.get(first.chapterId ?? "") ?? first.titleSnapshot,
            },
          ]
        : [];
    };

  return [
    ...[...ahead].flatMap(toChapter("ahead")),
    ...passed.map(({ chapterId, skillIds, title }): PlanChapter => ({
      chapterId,
      passed: true,
      place: "easier",
      skillIds,
      title,
    })),
    ...leftOut.flatMap(toChapter("leftOut")),
  ];
}

/** The chapter the learner names, as their buddy read its title. */
export function findPlanChapter({
  chapters,
  title,
}: {
  chapters: readonly PlanChapter[];
  title: string;
}): PlanChapter | undefined {
  const name = normalizeString(title);
  return chapters.find((chapter) => normalizeString(chapter.title) === name);
}
