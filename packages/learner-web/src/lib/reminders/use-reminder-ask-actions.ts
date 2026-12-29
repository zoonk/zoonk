"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type ReminderAskActions } from "@zoonk/learn/reminders/reminder-offer";
import { useSignUpHref } from "../../components/learn/use-sign-up-href";
import { useLearnerSummary } from "../learner/use-learner-summary";
import { claimStudyReminderOfferAction, updateStudyReminderAction } from "./study-reminder-actions";

/** The one ask for a daily reminder, answered inside a task's story. */
export function useReminderAskActions(): ReminderAskActions {
  const locale = useAppLocale();
  const signUpHref = useSignUpHref("/learn");
  const learner = useLearnerSummary();
  const isGuest = learner.status === "ready" && learner.summary.identity.isAnonymous;

  return {
    claim: () => claimStudyReminderOfferAction({ locale }),
    signUpHref: isGuest ? signUpHref : null,
    turnOff: (channel) =>
      updateStudyReminderAction({
        ...(channel === "email" ? { emailOn: false } : { pushOn: false }),
        locale,
      }),
    turnOn: ({ channel, time }) =>
      updateStudyReminderAction({
        ...(channel === "email" ? { emailOn: true } : { pushOn: true }),
        locale,
        time,
      }),
  };
}
