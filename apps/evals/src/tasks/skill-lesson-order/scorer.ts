import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type orderSkillLessons } from "@zoonk/ai/tasks/curriculum/skill-lesson-order";

export type SkillLessonOrderExpected = {
  /** Lesson titles that can't be among a plan's own lessons while better ones wait. */
  avoids: string[];
  /** What a plan of `size` lessons can't miss, each a lesson or any one of several. */
  needs: (string | string[])[];
  /** How many lessons the plan takes. */
  size: number;
};

type Order = Awaited<ReturnType<typeof orderSkillLessons>>["data"];

const MIN_SCORE = 5;
const MAX_SCORE = 10;

/** The cases give each lesson its title as its id, so the order reads as titles. */
export const scoreSkillLessonOrder: TaskScorer<SkillLessonOrderExpected> = ({
  output,
  testCase,
}) => {
  const { avoids, needs, size } = testCase.expected ?? { avoids: [], needs: [], size: 0 };
  const taken = new Set((JSON.parse(output) as Order).slice(0, size));

  const missing = needs
    .map((need) => [need].flat())
    .filter((titles) => !titles.some((title) => taken.has(title)))
    .map((titles) => `missing ${titles.join(" or ")}`);

  const wrong = avoids.filter((title) => taken.has(title)).map((title) => `took ${title}`);
  const misses = [...missing, ...wrong];
  const checks = needs.length + avoids.length;
  const share = checks > 0 ? misses.length / checks : 0;

  const score =
    misses.length === 0 ? MAX_SCORE : MIN_SCORE + (MAX_SCORE - 1 - MIN_SCORE) * (1 - share);

  return createFixedScore({
    conclusion: misses.length === 0 ? "None" : `${misses.join("; ")}.`,
    score: Math.round(score * 10) / 10,
  });
};
