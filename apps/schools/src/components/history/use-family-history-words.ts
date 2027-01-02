"use client";

import { useExtracted } from "next-intl";

/** What families did, and what the school did with them. */
export function useFamilyHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    addOwnContact: t("Family added a phone or email"),
    announceAbsence: t({
      description: "[button] Says ahead that a child won't come to school, or comes later.",
      message: "Away or late",
    }),
    answerFamilyRequest: t("Answered a family’s request"),
    answerMessage: t("Family answered"),
    askForAdult: t("Family asked to change who picks up"),
    bookMeeting: t("Meeting booked"),
    bookTogether: t("Meetings booked"),
    bringWords: t("Family wrote from their phone"),
    callFamily: t("Called the family"),
    cancelMeeting: t("Meeting time taken out"),
    changeQuietHours: t("Messages to families"),
    chooseLanguage: t("Family’s language"),
    offerMeetings: t("Times offered to families"),
    recordAiChoice: t("A family’s word on AI"),
    removeOwnContact: t("Family removed a phone or email"),
    sayAiChoice: t("A family’s word on AI"),
    sayNoAnswer: t("Called the family, no answer"),
    sayWhatTheySaid: t("Wrote what a family said"),
    sayWhereTheyAre: t("Wrote where a student is"),
    sendMessage: t("Message sent"),
    sendToSchool: t("Message to the whole school"),
    stopMessages: t("Family stopped messages"),
    takeBackAbsence: t("Coming after all"),
    takeBackMessage: t("Message taken back"),
    tellAboutReading: t("Families told what listens to students"),
    writeInTalk: t("Message sent"),
    writeToTeacher: t("Family wrote to a teacher"),
  };
}
