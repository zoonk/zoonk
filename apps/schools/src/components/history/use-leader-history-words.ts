"use client";

import { useExtracted } from "next-intl";

/** What whoever leads a school decides about all of it. */
export function useLeaderHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();
  const talk = t("Weekly talk");

  return {
    addToTalk: talk,
    bringTalkBack: talk,
    changeNoteKinds: t({
      description: "A school's settings: the few choices of a note a teacher writes with one tap.",
      message: "Quick notes",
    }),
    closeJoinAsk: t({
      description: "Somebody who asked to join a school was answered.",
      message: "Request to join answered",
    }),
    endTalk: talk,
    exportAnswer: t("Answer downloaded"),
    exportResults: t("Results downloaded"),
    exportTownResults: t("Results downloaded"),
    planTalk: talk,
    sayItHelped: talk,
    seeAbsenceNotice: t({
      description: "[history] The letter the law asks for about a student's absences.",
      message: "Notice of absences",
    }),
    seeToTalk: talk,
    takeInWhoAsked: t("Role given"),
    tickTalk: talk,
  };
}
