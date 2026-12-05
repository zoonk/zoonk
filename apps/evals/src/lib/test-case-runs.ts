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
