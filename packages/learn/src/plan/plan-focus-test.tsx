"use client";

import { type FocusTestSummary } from "@zoonk/core/learner/placement/focus-test-contract";
import { CrosshairIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useFocusTestTitle } from "../focus-test/use-focus-test-texts";
import { useTestFacts } from "../placement-test/use-test-facts";
import { usePlanScreen } from "./plan-context";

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
  const title = useFocusTestTitle();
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
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{t("Focus test")}</ListRowTitle>
          {focusTest.state === "notStarted" && (
            <ListRowDescription>{title(focusTest.suggestsFocus)}</ListRowDescription>
          )}
        </ListRowContent>
        <ListRowTrailing className="font-sans">{focusTestEnd(focusTest)}</ListRowTrailing>
      </ListRowBody>
    </ListRowLink>
  );
}
