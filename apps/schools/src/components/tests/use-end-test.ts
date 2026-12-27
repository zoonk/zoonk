"use client";

import { endTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { useExtracted } from "next-intl";
import { useTestReasons } from "./use-test-reasons";

/** Ends a test for its class, and shows from the top what everyone got. */
export function useEndTest(assignmentId: string) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());

  return {
    end: () =>
      change(() => endTestAction({ assignmentId }), {
        onDone: () => globalThis.scrollTo({ top: 0 }),
      }),
    name: t({
      description: "[button] Closes a test for the class, with what each student said so far.",
      message: "End the test",
    }),
    pending,
  };
}
