import "server-only";
import { db } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { getBandRank } from "../../learner/placement/placement-graph";
import { IS_READING_LESSON } from "../../library/language/reading/reading-lesson-identity";
import { chapterKey } from "../path/chapter-turns";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { type PlanGraph } from "../path/plan-state";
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

/**
 * What a language plan passed over right before the learner's start, in its own order: the rest of
 * the band they start inside, or else the whole band below; empty for a plan from zero.
 */
export async function listPassedBeforeStart(
  graph: Pick<PlanGraph, "skills">,
): Promise<PlanGraph["skills"]> {
  const passed = graph.skills.filter((skill) => skill.pastLevel);

  if (passed.length === 0) {
    return [];
  }

  const skills = await db.query.skills.findMany({
    columns: { id: true, level: true },
    where: { id: { in: passed.map((skill) => skill.skillId) } },
  });

  const levels = new Map(skills.map((skill) => [skill.id, skill.level]));

  const rankOf = ({ skillId }: PlanGraph["skills"][number]) => {
    const level = levels.get(skillId);
    return level ? getBandRank(level) : -1;
  };

  const highest = Math.max(...passed.map((skill) => rankOf(skill)));

  return passed.filter((skill) => rankOf(skill) === highest);
}
