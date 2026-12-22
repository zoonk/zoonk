import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type LessonQualityIssue } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { type LessonQualityCheckExpected } from "./test-cases";

function parseIssues(output: string): LessonQualityIssue[] | null {
  try {
    const parsed = JSON.parse(output) as { issues?: LessonQualityIssue[] };
    return Array.isArray(parsed.issues) ? parsed.issues : null;
  } catch {
    return null;
  }
}

function describe(issues: readonly LessonQualityIssue[]): string {
  return issues.length === 0
    ? "No blocking issues."
    : issues
        .map(
          (issue) => `[screen ${issue.screen === null ? "-" : issue.screen + 1}] ${issue.problem}`,
        )
        .join(" ");
}

function scoreClean(blocking: readonly LessonQualityIssue[]): number {
  if (blocking.length === 0) {
    return 10;
  }

  return 6;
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

  const issues = parseIssues(output);

  if (issues === null) {
    return {
      ...createFixedScore({ conclusion: "Invalid review output.", score: 6 }),
      classification: { expected: expected.verdict, predicted: null },
    };
  }

  const blocking =
    "practice" in expected
      ? issues.filter(
          (issue) => issue.screen === expected.screen - 1 && issue.practice === expected.practice,
        )
      : issues;

  const verdict = blocking.length > 0 ? "fail" : "pass";
  const predicted = issues === null ? null : verdict;
  const classification = { expected: expected.verdict, predicted };

  const score =
    expected.verdict === "pass" ? scoreClean(blocking) : scorePlanted({ blocking, expected });

  return { ...createFixedScore({ conclusion: describe(blocking), score }), classification };
};
