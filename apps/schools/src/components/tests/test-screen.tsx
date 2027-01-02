"use client";

import { getWaitingSheets, subscribeToSheets } from "@/offline/waiting-sheets";
import { type ClassForTest, type TestPage } from "@zoonk/core/schools/tests/get-test";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePrintTest } from "./print-test";
import { TestDraft } from "./test-draft";
import { TestResults } from "./test-results";

/** The pile was read faster than a slow line sends it, so the page is read again as the last ones arrive. */
function useArrivingSheets(assignmentId: string) {
  const router = useRouter();

  const count = useSyncExternalStore(
    subscribeToSheets,
    () => getWaitingSheets().filter(({ input }) => input.assignmentId === assignmentId).length,
    () => 0,
  );

  const before = useRef(count);

  useEffect(() => {
    if (count < before.current) {
      router.refresh();
    }

    before.current = count;
  }, [count, router]);
}

/** One test on one address, from its first draft to what its class answered. */
export function TestScreen({
  assignmentId,
  classes,
  test,
}: {
  assignmentId: string;
  /** Their other classes that could have it too, once it's given. */
  classes: readonly ClassForTest[];
  test: TestPage;
}) {
  useArrivingSheets(assignmentId);
  const { isPreparing, print, printing } = usePrintTest(assignmentId);
  const shared = { assignmentId, isPrinting: isPreparing, onPrint: print, test };

  return (
    <>
      {test.isGiven || !test.mayChange ? (
        <TestResults {...shared} classes={classes} />
      ) : (
        <TestDraft {...shared} />
      )}
      {printing}
    </>
  );
}
