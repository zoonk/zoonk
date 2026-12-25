import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type LessonQualityIssue } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { type LessonQualityCheckExpected } from "./test-cases";

function describe(issues: readonly LessonQualityIssue[]): string {
  return issues.length === 0
    ? "No blocking issues."
    : issues
        .map(
          (issue) => `[screen ${issue.screen === null ? "-" : issue.screen + 1}] ${issue.problem}`,
        )
        .join(" ");
}

function scorePlanted({
  blocking,
  expected,
}: {
  blocking: readonly LessonQualityIssue[];
  expected: { screen: number | null };
}): number {
  const plantedScreen = expected.screen === null ? null : expected.screen - 1;
  const onScreen = blocking.filter((issue) => issue.screen === plantedScreen);

  if (onScreen.length > 0) {
    return 10;
  }

  return blocking.length > 0 ? 7 : 6;
}

export const scoreLessonQualityCheck: TaskScorer<LessonQualityCheckExpected> = ({
  output,
  testCase,
}) => {
  const { expected } = testCase;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const { issues } = JSON.parse(output) as { issues: LessonQualityIssue[] };

  const blocking =
    "practice" in expected
      ? issues.filter(
          (issue) => issue.screen === expected.screen - 1 && issue.practice === expected.practice,
        )
      : issues;

  const predicted = blocking.length > 0 ? "fail" : "pass";
  const classification = { expected: expected.verdict, predicted };

  const cleanScore = blocking.length === 0 ? 10 : 6;

  const score = expected.verdict === "pass" ? cleanScore : scorePlanted({ blocking, expected });

  return { ...createFixedScore({ conclusion: describe(blocking), score }), classification };
};
