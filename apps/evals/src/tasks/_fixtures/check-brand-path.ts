import { summarizeChecks } from "@/lib/score";
import { type TaskCodeChecks } from "@/lib/types";
import { usesAny } from "@/lib/words";
import { type BrandAnswer } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { collectJsonStrings } from "@zoonk/utils/json";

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
  const text = collectJsonStrings(path).join("\n");
  const flaws = findFlaws(path);

  const checks = [
    { passed: flaws.length === 0, problem: flaws.join(" ") },
    {
      passed: path.lessons.every((lesson) => lesson.description !== "" && lesson.canDo !== ""),
      problem: "A lesson says nothing about what it covers",
    },
    ...(testCase.expected?.absent ?? []).map((word) => ({
      passed: !usesAny(text, [word]),
      problem: `Holds "${word}"`,
    })),
  ];

  return summarizeChecks(checks);
}
