"use client";

import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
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
import { useLevelTestName } from "../language/level-test/use-level-test-name";
import { useTestFacts } from "../placement-test/use-test-facts";
import { usePlanScreen } from "./plan-context";

type PlacementTestRow = NonNullable<PlanPathView["placementTest"]>;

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

/** The test the Plan opens; null when there's nothing left to ask. */
export function usePlacementTestRow(): PlacementTestRow | null {
  const { placementTest: test } = usePlanScreen().plan;
  return test && (test.state !== "start" || test.estimatedMinutes > 0) ? test : null;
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
  const rowEnd = useRowEnd();
  const levelTestName = useLevelTestName();
  const { languageAim } = usePlanScreen().plan;
  const test = usePlacementTestRow();

  if (!test) {
    return null;
  }

  const end = rowEnd(test);
  const offer = test.kind === "learn" && !end;
  const courseTitle = offer ? t("Skip what you already know") : t("Test what you know");

  const detail = offer
    ? t({
        description:
          "[placement-test] The name of a course's placement test, on the card that offers it.",
        message: "Test",
      })
    : end;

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
            {test.kind === "language"
              ? levelTestName(languageAim?.targetLanguage ?? null)
              : courseTitle}
          </ListRowTitle>
        </ListRowContent>
        {detail && <ListRowTrailing className="font-sans">{detail}</ListRowTrailing>}
      </ListRowBody>
    </ListRowLink>
  );
}
