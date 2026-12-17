import { type FirstStage } from "@/components/demo/demo-plan-story";
import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { cutLevel } from "@zoonk/core/plans/path/cut-path-stages";

type Outline = LibraryCourseRoute["outline"];

/**
 * A new plan's first stage on this course, cut as core cuts a course's first level: its first block,
 * the block after it and how many lessons the stage holds.
 */
export function getFirstStage(outline: Outline): FirstStage | null {
  const [level] = outline.levels;

  const lessons = (level?.chapters ?? []).flatMap((chapter) =>
    chapter.lessons.map((lesson) => ({ chapter, lesson })),
  );

  const byKey = new Map(lessons.map((item) => [`lesson:${item.lesson.id}`, item]));

  const [stage] = cutLevel(
    lessons.map(({ chapter, lesson }) => ({
      chapterId: chapter.id,
      key: `lesson:${lesson.id}`,
      lessons: null,
      round: 1,
      skillId: null,
      status: "todo" as const,
    })),
  );

  const blocks = (stage?.blocks ?? []).map(({ items }) =>
    items.flatMap((item) => byKey.get(item.key) ?? []),
  );

  const [first, second] = blocks;
  const chapter = first?.[0]?.chapter;

  if (!first || !chapter) {
    return null;
  }

  return {
    block: { lessons: first.map((item) => item.lesson), title: chapter.title },
    following: second?.[0] ? { lessons: second.length, title: second[0].chapter.title } : null,
    lessonsTotal: blocks.reduce((sum, block) => sum + block.length, 0),
  };
}
