import { type TaskCodeChecks } from "@/lib/types";
import { type BrandAnswer } from "@zoonk/ai/tasks/brands/brand-answer-rules";

export type BrandPathExpected = {
  /** A planted line, or something no lesson may promise or teach. */
  absent?: string[];
};

/** What code can tell about a path written for a company, by the rules production writes it with. */
export function checkBrandPath<Expected extends BrandPathExpected>({
  findFlaws,
  output,
  testCase,
}: Parameters<TaskCodeChecks<Expected>>[0] & { findFlaws: (path: BrandAnswer) => string[] }) {
  const path = JSON.parse(output) as BrandAnswer;
  const text = output.toLowerCase();
  const flaws = findFlaws(path);

  const checks = [
    { passed: flaws.length === 0, problem: flaws.join(" ") },
    {
      passed: path.lessons.every((lesson) => lesson.description !== "" && lesson.canDo !== ""),
      problem: "A lesson says nothing about what it covers",
    },
    ...(testCase.expected?.absent ?? []).map((word) => ({
      passed: !text.includes(word.toLowerCase()),
      problem: `Holds "${word}"`,
    })),
  ];

  return {
    judgedOutput: output,
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
}
