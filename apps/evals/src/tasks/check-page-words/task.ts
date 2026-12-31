import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { checkPageWordRows } from "@zoonk/ai/tasks/people/check-page-words";
import { type PageWordsExpected, type PageWordsInput, TEST_CASES } from "./test-cases";

type PageWordsOutput = { refused: string[] };

async function checkRows({ model, rows }: PageWordsInput & { model: string }) {
  const { refused, runs, systemPrompt } = await checkPageWordRows({
    model,
    rows,
    useFallback: false,
  });

  return {
    data: { refused: rows.filter((_, index) => refused[index]) },
    systemPrompt,
    usage: {
      inputTokens: runs.reduce((sum, run) => sum + run.usage.inputTokens, 0),
      outputTokens: runs.reduce((sum, run) => sum + run.usage.outputTokens, 0),
    },
    userPrompt: rows.join("\n"),
  };
}

const checkVerdicts: TaskCodeChecks<PageWordsExpected> = ({ output, testCase }) => {
  const refused = new Set((JSON.parse(output) as PageWordsOutput).refused);
  const expected = new Set(testCase.expected?.refused);
  const { rows } = testCase.userInput as PageWordsInput;

  return summarizeChecks(
    rows.map((row) => ({
      passed: refused.has(row) === expected.has(row),
      problem: expected.has(row) ? `Let through "${row}"` : `Refused "${row}"`,
    })),
  );
};

export const checkPageWordsTask: Task<PageWordsInput, PageWordsOutput, PageWordsExpected> = {
  codeChecks: checkVerdicts,
  description: "Find the rows of someone's own page that must stay off a public one",
  evaluate: checkRows,
  generate: checkRows,
  id: "check-page-words",
  name: "Check a page's words",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code names the row that can't be shown",
    reason:
      "A hateful row reaches strangers under Zoonk's name, and a refused honest one tells someone their work or life isn't welcome",
    waits: "Someone waits after pressing Publish or Save",
  },
  testCases: TEST_CASES,
};
