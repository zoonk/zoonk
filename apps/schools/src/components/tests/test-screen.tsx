"use client";

import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { usePrintTest } from "./print-test";
import { TestDraft } from "./test-draft";
import { TestResults } from "./test-results";

/** One test on one address, from its first draft to what its class answered. */
export function TestScreen({ assignmentId, test }: { assignmentId: string; test: TestPage }) {
  const { isPreparing, print, printing } = usePrintTest(assignmentId);
  const shared = { assignmentId, isPrinting: isPreparing, onPrint: print, test };

  return (
    <>
      {test.isGiven || !test.mayChange ? <TestResults {...shared} /> : <TestDraft {...shared} />}
      {printing}
    </>
  );
}
