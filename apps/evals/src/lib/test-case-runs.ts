import { type TestCase } from "./types";

export function getBaseTestCaseId(testCaseRunId: string): string {
  return testCaseRunId.replace(/-\d+$/u, "");
}

export function getTestCaseRunId({
  runNumber,
  testCaseId,
}: {
  runNumber: number;
  testCaseId: string;
}): string {
  return `${testCaseId}-${runNumber}`;
}

export function getTestCaseRunIds({
  runsPerTestCase,
  testCases,
}: {
  runsPerTestCase: number;
  testCases: Pick<TestCase, "id">[];
}): string[] {
  return testCases.flatMap((testCase) =>
    Array.from({ length: runsPerTestCase }, (_, runIndex) =>
      getTestCaseRunId({ runNumber: runIndex + 1, testCaseId: testCase.id }),
    ),
  );
}

/**
 * The saved runs that price a planned one: its case's own when it has any, since a case's input
 * sets its size, else every run of the task.
 */
export function pricingRuns<T extends { testCaseId: string }>(runs: T[], runId: string): T[] {
  const caseId = getBaseTestCaseId(runId);
  const own = runs.filter((run) => getBaseTestCaseId(run.testCaseId) === caseId);

  return own.length > 0 ? own : runs;
}
