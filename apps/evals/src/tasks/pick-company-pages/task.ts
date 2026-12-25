import { scoreFlaws } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type PickCompanyPagesParams,
  pickCompanyPages,
} from "@zoonk/ai/tasks/brands/pick-company-pages";
import { type PickExpected, TEST_CASES } from "./test-cases";

type Output = { pages: number[] };

function findFlaws({
  expected: { fits = [], needs },
  output: { pages },
}: {
  expected: PickExpected;
  output: Output;
}): string[] {
  const known = new Set([...fits, ...needs]);

  return [
    needs.some((page) => !pages.includes(page)) && "Missed the page that says it",
    pages.some((page) => !known.has(page)) && "Took a page about something else",
  ].filter((flaw) => typeof flaw === "string");
}

export const pickCompanyPagesTask: Task<PickCompanyPagesParams, Output, PickExpected> = {
  description: "Pick the pages of a big help center an answer is written from",
  generate: pickCompanyPages,
  id: "pick-company-pages",
  latencyBudget: { p50: 3, p95: 6 },
  name: "Pick company pages",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The step that writes the answer",
    reason: "A missed page leaves the answer without the company's own steps",
    waits: "The person who asked, before the answer's writing starts",
  },
  score: ({ output, testCase }) => {
    const flaws = testCase.expected
      ? findFlaws({ expected: testCase.expected, output: JSON.parse(output) as Output })
      : [];

    return scoreFlaws(flaws);
  },
  testCases: TEST_CASES,
};
