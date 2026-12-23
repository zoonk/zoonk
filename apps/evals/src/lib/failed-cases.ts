import { getTaskResults } from "./eval-runner";
import { findTestCaseForOutput } from "./output-loader";
import { calculateScore, hasValidScore } from "./score-calculation";
import { getTestCaseRunIds } from "./test-case-runs";
import { type EvalResult, type RegisteredTask } from "./types";

const FULL_MARKS = 10;

/** A paid judge's score is a reading, not a failure, so only what code decides counts here. */
function failedItsChecks(result: EvalResult): boolean {
  const { classification, codeCheck, judge } = result;

  if (codeCheck && codeCheck.passed < codeCheck.total) {
    return true;
  }

  if (classification && classification.predicted !== classification.expected) {
    return true;
  }

  return !judge && hasValidScore(result) && calculateScore(result) < FULL_MARKS;
}

/**
 * The cases whose sampled runs (run 1 up to `--runs`), for any of the models, failed a code check,
 * picked the wrong label or failed to generate: what a prompt change is iterating on.
 */
export async function failedCaseIds({
  modelIds,
  runsPerTestCase,
  task,
}: {
  modelIds: string[];
  runsPerTestCase: number;
  task: RegisteredTask;
}): Promise<Set<string>> {
  const runIds = new Set(getTestCaseRunIds({ runsPerTestCase, testCases: task.testCases }));

  const runs = await Promise.all(
    modelIds.map(async (modelId) => {
      const results = await getTaskResults(task.id, modelId, runIds);

      return [
        ...(results?.failedRuns ?? []).map((run) => run.testCaseId),
        ...(results?.results ?? [])
          .filter((result) => failedItsChecks(result))
          .map((result) => result.testCase.id),
      ];
    }),
  );

  return new Set(
    runs.flat().flatMap((testCaseId) => findTestCaseForOutput({ task, testCaseId })?.id ?? []),
  );
}
