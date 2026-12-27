"use client";

import { useExtracted } from "next-intl";
import { useTestReasons } from "../tests/use-test-reasons";

/** What to say when a change to a test for many classes is turned down. */
export function useRoundReasons(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    ...useTestReasons(),
    given: t("It was given already"),
    noDays: t("Pick its days first"),
    noQuestions: t("One of its tests has no questions yet"),
    otherDraft: t("You’re already making another one. Finish or delete it first."),
    roundOver: t("Its last day has passed"),
    started: t("A class already has it"),
  };
}
