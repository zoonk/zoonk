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
    endTalk: talk,
    exportResults: t("Results downloaded"),
    planTalk: talk,
    sayItHelped: talk,
    seeAbsenceNotice: t({
      description: "[history] The letter the law asks for about a student's absences.",
      message: "Notice of absences",
    }),
    seeToTalk: talk,
    tickTalk: talk,
  };
}
