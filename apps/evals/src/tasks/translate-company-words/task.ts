import { type Task } from "@/lib/types";
import {
  type TranslateCompanyWordsParams,
  findFlawedLines,
  translateCompanyWords,
} from "@zoonk/ai/tasks/teams/translate-company-words";
import { z } from "zod";
import { TEST_CASES } from "./test-cases";

type Output = { lines: string[] };

const outputSchema = z.object({ lines: z.array(z.string()) });

export const translateCompanyWordsTask: Task<TranslateCompanyWordsParams, Output> = {
  codeChecks: ({ output, testCase }) => {
    const { lines } = testCase.userInput as unknown as TranslateCompanyWordsParams;
    const flawed = findFlawedLines(lines, outputSchema.parse(JSON.parse(output)).lines);

    return {
      passed: lines.length - flawed.length,
      problems: flawed.map((line) => `Lost, or its number is wrong: ${line}`),
      total: lines.length,
    };
  },
  description: "Write a company's policy and own words in another language its people read",
  generate: translateCompanyWords,
  id: "translate-company-words",
  name: "Translate a company's words",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Somebody who signs that they read it, in the only language they may read well",
    reason: "They're held to what it says, so a lost condition or a wrong number harms them",
    waits: "Nobody: people read the company's own words until it's there",
  },
  testCases: TEST_CASES,
};
