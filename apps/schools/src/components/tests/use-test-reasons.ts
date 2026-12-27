"use client";

import { MOST_WITH_CARDS } from "@zoonk/core/schools/tests/test-rules";
import { useExtracted } from "next-intl";

/** What to say when a change to a test is turned down. */
export function useTestReasons(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    aiOff: t("Your school turned this off"),
    alreadySeen: t("Students can already see it."),
    dayPassed: t("That day has passed. Pick another."),
    enoughWritten: t("That’s all the new questions for this test. Write your own or pick one."),
    given: t("This test was given already, so its questions stay as they are"),
    missing: t("Give a grade for it first, or say it doesn’t count."),
    noQuestions: t("Add a question first"),
    nobody: t("Nobody is in this class yet"),
    notForCards: t(
      "Cards are for questions with up to 4 choices, {most, number} questions at most",
      { most: MOST_WITH_CARDS },
    ),
    notWritten: t("That one didn’t come out right. Try again."),
    nothingElse: t("No other question like this one"),
    nothingLate: t("It counts already"),
    onScreen: t("One of them answered on a screen, so those answers are theirs"),
    otherVersion: t("Their sheet is another version of the test"),
    sharedAlready: t("Its results went out, so it stays closed"),
    stillOpen: t("Some students can still take it"),
    tooMany: t("That’s as many questions as a test takes"),
    tooOldForThem: t("This is for older students"),
    yearClosed: t("This year is closed"),
  };
}
