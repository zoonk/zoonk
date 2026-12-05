"use client";

import { type FocusTestSummary } from "@zoonk/core/learner/placement/focus-test-contract";
import { CrosshairIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useTestFacts } from "../placement-test/use-test-facts";
import { usePlanScreen } from "./plan-context";
import { useFallsShort } from "./plan-coverage";

/**
 * Where the test opens, for a learner who hasn't started it and whose time doesn't cover
 * everything: where a focus would help most.
 */
export function useFocusTestOfferHref(): string | null {
  const { focusTestHref, plan } = usePlanScreen();
  const fallsShort = useFallsShort();
  const offered = fallsShort && plan.focusTest?.state === "notStarted" && plan.focusTest.offer;

  return (offered && focusTestHref) || null;
}

export function useTakeFocusTestLabel(): string {
  const t = useExtracted();

  return t({
    description: "Link that opens the Focus test, for a learner who has not taken it.",
    message: "Take the Focus test",
  });
}

/** The row's end: how far into a test under way, or that its result opens from here. */
function useFocusTestEnd() {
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

export function PlanFocusTest() {
  const t = useExtracted();
  const focusTestEnd = useFocusTestEnd();
  const { focusTestHref, plan } = usePlanScreen();
  const { focusTest } = plan;

  if (!focusTest || !focusTestHref) {
    return null;
  }

  return (
    <ListRowLink href={focusTestHref}>
      <ListRowLeading>
        <ListRowIcon>
          <CrosshairIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{t("Focus test")}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">{focusTestEnd(focusTest)}</ListRowTrailing>
    </ListRowLink>
  );
}
