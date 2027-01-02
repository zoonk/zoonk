"use client";

import { useExtracted } from "next-intl";

/** The same for a test many classes take at once. */
export function useRoundHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();

  const beingMade = t({
    description: "In a list of what changed: a test for many classes that isn't given yet.",
    message: "Test for many classes being made",
  });

  return {
    addRoundTests: beingMade,
    askRoundQuestions: t("Questions made"),
    changeRound: beingMade,
    changeRoundTest: beingMade,
    draftRound: beingMade,
    dropRound: t("Test for many classes deleted"),
    fixRoundKey: t("Answer key of a test corrected"),
    giveRound: t("Test given to many classes"),
    keepRoundKey: t("Answer key of a test kept"),
    moveRound: t("Last day of a test moved"),
    takeBackRound: t("Test for many classes taken back"),
    tellOffice: t("Answer key of a test reported"),
  };
}
