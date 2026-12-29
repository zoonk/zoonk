import "server-only";
import { db } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { getBandRank } from "../../learner/placement/placement-graph";
import { ALPHABET_IDENTITY_PREFIX } from "../../library/language/alphabet/alphabet-identity";
import { chapterKey } from "../path/chapter-turns";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { type PlanContext } from "./plan-context";
import { loadChapterTitles } from "./plan-view";

/**
 * `ahead`: with lessons to do, in path order. `easier`: from below the level the learner started
 * at, so not in their plan. `leftOut`: taken out by the learner.
 */
export type PlanChapter = {
  chapterId: string | null;
  place: "ahead" | "easier" | "leftOut";
  skillIds: string[];
  title: string;
};

type Item = PlanContext["items"][number];

/** A chapter with only its reading lesson left has nothing a learner can move. */
async function withoutReadingLessons(items: readonly Item[]): Promise<Item[]> {
  const reading = await db.query.lessons.findMany({
    columns: { id: true },
    where: {
      id: { in: items.flatMap((item) => item.lessonId ?? []) },
      identityKey: { like: `${ALPHABET_IDENTITY_PREFIX}%` },
    },
  });

  const ids = new Set(reading.map((lesson) => lesson.id));
  return items.filter((item) => !ids.has(item.lessonId ?? ""));
}

function groupChapters(items: readonly Item[]) {
  return Map.groupBy(items, (item) => chapterKey({ ...item, key: item.id }));
}

/** The chapters a language learner can name: what their buddy sees and what a move finds. */
export async function listPlanChapters({
  items,
  state,
}: Pick<PlanContext, "items" | "state">): Promise<PlanChapter[]> {
  const open = items.filter(
    (item) => LEARN_KINDS.has(item.kind) && (item.status === "todo" || item.status === "skipped"),
  );

  const lessons = await withoutReadingLessons(open);
  const ahead = groupChapters(lessons.filter((item) => item.status === "todo"));
  const skipped = groupChapters(lessons.filter((item) => item.status === "skipped"));
  const leftOut = [...skipped].filter(([key]) => !ahead.has(key));

  const titles = await loadChapterTitles([
    ...new Set(lessons.flatMap((item) => item.chapterId ?? [])),
  ]);

  const toChapter =
    (place: "ahead" | "leftOut") =>
    ([, rows]: [string, Item[]]): PlanChapter[] => {
      const skillIds = [...new Set(rows.flatMap((item) => item.skillId ?? []))];
      const [first] = rows;

      return first && skillIds.length > 0
        ? [
            {
              chapterId: first.chapterId,
              place,
              skillIds,
              title: titles.get(first.chapterId ?? "") ?? first.titleSnapshot,
            },
          ]
        : [];
    };

  const easier = state.graph.skills.flatMap((skill): PlanChapter[] =>
    skill.pastLevel
      ? [{ chapterId: null, place: "easier", skillIds: [skill.skillId], title: skill.name }]
      : [],
  );

  return [
    ...[...ahead].flatMap(toChapter("ahead")),
    ...easier,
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

/** The whole level below the one the learner started at, in its own order; empty without one. */
export async function listLevelBelow(chapters: readonly PlanChapter[]): Promise<PlanChapter[]> {
  const easier = chapters.filter((chapter) => chapter.place === "easier");

  const skills = await db.query.skills.findMany({
    columns: { id: true, level: true },
    where: { id: { in: easier.flatMap((chapter) => chapter.skillIds) } },
  });

  const levels = new Map(skills.map((skill) => [skill.id, skill.level]));

  const ranks = easier.map((chapter) => {
    const level = levels.get(chapter.skillIds[0] ?? "");
    return level ? getBandRank(level) : -1;
  });

  const highest = Math.max(...ranks);

  return easier.filter((_, index) => ranks[index] === highest);
}
