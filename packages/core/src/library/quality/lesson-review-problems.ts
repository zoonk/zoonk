import { isDeepStrictEqual } from "node:util";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";

type Screens = Readonly<CheckLessonQualityParams["lesson"]["screens"]>;

export function matchingScreenIndexes({
  from,
  screen,
  to,
}: {
  from: Screens;
  screen: number;
  to: Screens;
}): number[] {
  const original = from[screen];

  if (!original) {
    return [];
  }

  // Match screens that stayed put first, so a copy can't take another screen's finding.
  if (isDeepStrictEqual(original, to[screen])) {
    return [screen];
  }

  return to.flatMap((candidate, index) =>
    isDeepStrictEqual(original, candidate) && !isDeepStrictEqual(candidate, from[index])
      ? [index]
      : [],
  );
}

export function wasFlagged({
  after,
  before,
  flaggedScreens,
  screen,
}: {
  after: Screens;
  before: Screens;
  flaggedScreens: readonly (number | null)[];
  screen: number;
}): boolean {
  const matches = matchingScreenIndexes({ from: after, screen, to: before });
  const [original] = matches;

  return (
    original !== undefined &&
    matches.length === 1 &&
    flaggedScreens.includes(original) &&
    matchingScreenIndexes({ from: before, screen: original, to: after }).length === 1
  );
}

export function toReviewProblems(
  issues: readonly { problem: string; fix: string; screen: number | null }[],
) {
  return issues.map(({ problem, fix, screen }) => ({
    problem: `${problem} Fix: ${fix}`,
    screen,
    source: "review" as const,
  }));
}
