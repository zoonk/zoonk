"use client";

import { type FocusTestSummary } from "@zoonk/core/learner/placement/focus-test-contract";
import { useExtracted } from "next-intl";
import { useTestFacts } from "../placement-test/use-test-facts";

/** The row's end: how far into a test under way, or that its result opens from here. */
export function useFocusTestEnd() {
  const t = useExtracted();
  const facts = useTestFacts();

  return function focusTestEnd({ sitting, state }: FocusTestSummary): string | null {
    if (state === "notStarted") {
      return null;
    }

    if (state === "sitting") {
      return (
        sitting && facts.nextQuestion({ answered: sitting.answered, total: sitting.questions })
      );
    }

    return t({ description: "A row's end: the test's result opens from it.", message: "Result" });
  };
}
