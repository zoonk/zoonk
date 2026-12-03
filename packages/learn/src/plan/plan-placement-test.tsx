"use client";

import { type PlanView } from "@zoonk/core/plans/plan-view-contract";
import { FastForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useTestFacts } from "../placement-test/use-test-facts";
import { usePlanScreen } from "./plan-context";

type PlacementTestRow = NonNullable<PlanView["placementTest"]>;

/** What the row's end says: how far into it, or that a result waits behind it. */
function useRowEnd() {
  const t = useExtracted();
  const facts = useTestFacts();

  return function rowEnd(test: PlacementTestRow): string | null {
    if (test.kind === "learn" && test.attempt) {
      return facts.nextQuestion({ answered: test.attempt.answered, total: test.attempt.questions });
    }

    if (test.kind === "language" && test.state === "continue") {
      return test.answered !== undefined && test.total !== undefined
        ? facts.nextQuestion({ answered: test.answered, total: test.total })
        : null;
    }

    return test.result
      ? t({ description: "A row's end: the test's result opens from it.", message: "Result" })
      : null;
  };
}

/** The Plan's way into the test of what the learner already knows, and its last result. */
export function PlanPlacementTest({
  levelTestHref,
  placementTestHref,
}: {
  levelTestHref: string;
  placementTestHref: string;
}) {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const rowEnd = useRowEnd();
  const test = plan.placementTest;

  if (!test || (test.state === "start" && test.estimatedMinutes === 0)) {
    return null;
  }

  const end = rowEnd(test);

  return (
    <ListRowLink href={test.kind === "language" ? levelTestHref : placementTestHref}>
      <ListRowLeading>
        <ListRowIcon>
          <FastForwardIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>
            {test.kind === "language" ? t("Level test") : t("Test what you know")}
          </ListRowTitle>
        </ListRowContent>
        {end && <ListRowTrailing className="font-sans">{end}</ListRowTrailing>}
      </ListRowBody>
    </ListRowLink>
  );
}
