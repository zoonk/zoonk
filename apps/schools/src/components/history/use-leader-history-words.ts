"use client";

import { useExtracted } from "next-intl";

/** What whoever leads a school decides about all of it. */
export function useLeaderHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();
  const calendar = t("School calendar");
  const talk = t("Weekly talk");

  const added = t("Schools added");

  const town = t({
    description: "[history] A school's answer to the town that asked for it.",
    message: "Answer to the town",
  });

  return {
    acceptTownAgreement: t("Agreement accepted"),
    addSchoolDays: calendar,
    addToTalk: talk,
    addTownSchools: added,
    answerTown: town,
    askedByTown: t("Asked by a town"),
    bringTalkBack: talk,
    changeNoteKinds: t({
      description: "A school's settings: the few choices of a note a teacher writes with one tap.",
      message: "Quick notes",
    }),
    closeJoinAsk: t({
      description: "Somebody who asked to join a school was answered.",
      message: "Request to join answered",
    }),
    comeBackTo: talk,
    endTalk: talk,
    endTownSchool: t("School taken off the list"),
    exportAnswer: t("Answer downloaded"),
    exportResults: t("Results downloaded"),
    exportTownResults: t("Results downloaded"),
    inviteTownLeader: t("Invited by the town"),
    leaveTown: t("Left the town"),
    letSchoolIn: t({
      description:
        "[history] A town's office said whether a school that said yes is one of its own.",
      message: "Answer to the school",
    }),
    planTalk: talk,
    removeSchoolDays: calendar,
    sayItHelped: talk,
    schoolLeftTown: t("School left"),
    schoolSaidNo: t("School said no"),
    schoolSaidYes: t("School said yes"),
    seeAbsenceNotice: t({
      description: "[history] The letter the law asks for about a student's absences.",
      message: "Notice of absences",
    }),
    seeToTalk: talk,
    setDayLength: calendar,
    setHolidayDate: calendar,
    setSchoolCycle: calendar,
    setYearDates: calendar,
    splitYear: calendar,
    takeInWhoAsked: t("Role given"),
    tickTalk: talk,
    townLetGo: t("Let go by the town"),
    townLetIn: t("Let in by the town"),
    townTurnedDown: t("Turned down by the town"),
  };
}
