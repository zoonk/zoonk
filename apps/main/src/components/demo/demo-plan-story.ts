import todayFixtures from "@zoonk/core/fixtures/today.json";
import { type GoalNext, goalNextSchema } from "@zoonk/core/stops/goal-next-contract";

/** A plan's first stage, as core cuts it: its first block's lessons, the block after it and its size. */
export type FirstStage = {
  block: { lessons: readonly { id: string; title: string }[]; title: string };
  following: { lessons: number; title: string };
  lessonsTotal: number;
};

/**
 * What's next on a plan's first day, as Today shows it: stage 1 with nothing done yet, its first
 * block's lessons under their chapter's name with the first one next, the block's practice, and the
 * block after it.
 */
export function toFirstToday({ block, following, lessonsTotal }: FirstStage): GoalNext {
  const next = goalNextSchema.parse(todayFixtures["first-day"].next);
  const [template] = next.status === "study" ? next.block.stops : [];
  const practice = next.status === "study" ? next.block.stops.at(-1) : undefined;

  if (next.status !== "study" || !next.stage?.end || !template || !practice) {
    throw new Error("The first-day fixture has no block in a stage");
  }

  const lessons = block.lessons.map((lesson) => ({
    ...template,
    key: `lesson:${lesson.id}`,
    lessonId: lesson.id,
    planItemId: null,
    summary: null,
    title: lesson.title,
  }));

  return {
    ...next,
    block: {
      ...next.block,
      stops: [...lessons, { ...practice, planItemId: null }],
      title: block.title,
    },
    following,
    nextKey: lessons[0]?.key ?? null,
    review: null,
    stage: { ...next.stage, lessonsDone: 0, lessonsTotal, number: 1 },
  };
}
