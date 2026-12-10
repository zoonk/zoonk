import { generateScore } from "./score";
import {
  type CodeCheckResult,
  type Criterion,
  type TaskScoreResult,
  type TestCase,
  getJudgeExpectations,
} from "./types";

export { type CodeCheckResult } from "./types";

/** An output with no part that passed its code checks has nothing for the judge to read. */
export async function scoreWithCodeChecks({
  check,
  criteria,
  output,
  testCase,
}: {
  check: (output: string) => CodeCheckResult | Promise<CodeCheckResult>;
  criteria: Criterion[];
  output: string;
  testCase: TestCase;
}): Promise<TaskScoreResult> {
  const result = await check(output);
  const codeCheck = { passed: result.passed, problems: result.problems, total: result.total };

  const legacyKeyLocators =
    result.keySolveOutput === undefined ? result.keyFlawLocators : undefined;

  if (result.passed === 0) {
    return {
      codeCheck,
      problems: [],
      score: 1,
      ...(legacyKeyLocators ? { itemsScored: 0, keyFlaws: [] } : {}),
    };
  }

  const judged = await generateScore({
    criteria,
    expectations: getJudgeExpectations(testCase),
    keyFlawLocators: legacyKeyLocators,
    output: result.judgedOutput,
    prompt: JSON.stringify(testCase.userInput, null, 2),
  });

  return { ...judged, codeCheck };
}
