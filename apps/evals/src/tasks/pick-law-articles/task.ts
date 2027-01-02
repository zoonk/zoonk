import { scoreCheckShare } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type PickLawArticlesParams,
  pickLawArticles,
} from "@zoonk/ai/tasks/lesson-laws/pick-law-articles";
import { type PickLawArticlesExpected, TEST_CASES } from "./test-cases";

type PickLawArticlesOutput = { articles: number[] };

function readArticle({ index, line }: { index: string; line: number }): string | null {
  const entry = index.split("\n").find((text) => text.startsWith(`${line}. `));
  return entry?.slice(`${line}. `.length).split(": ")[0] ?? null;
}

const scorePickLawArticles: TaskScorer<PickLawArticlesExpected> = ({ output, testCase }) => {
  const { expected } = testCase;
  const { index } = testCase.userInput as PickLawArticlesParams;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const { articles } = JSON.parse(output) as PickLawArticlesOutput;
  const picked = new Set(articles.map((line) => readArticle({ index, line })));

  return scoreCheckShare([
    { label: "only lines of the index", passed: !picked.has(null) },
    ...expected.includes.map((article) => ({ label: article, passed: picked.has(article) })),
    ...expected.leavesOut.map((article) => ({
      label: `no ${article}`,
      passed: !picked.has(article),
    })),
  ]);
};

export const pickLawArticlesTask: Task<
  PickLawArticlesParams,
  PickLawArticlesOutput,
  PickLawArticlesExpected
> = {
  description:
    "Pick, from a law's index, the articles a lesson or a set of exam questions is written from and checked against",
  generate: pickLawArticles,
  id: "pick-law-articles",
  name: "Pick law articles",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code gives the picked articles' text to the writer and the key check",
    reason: "An article left out is a rule or an exception the questions get wrong",
    waits: "Prepared in the background, or while a learner waits for a mock exam",
  },
  score: scorePickLawArticles,
  testCases: TEST_CASES,
};
