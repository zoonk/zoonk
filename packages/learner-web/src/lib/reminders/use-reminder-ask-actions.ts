"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type ReminderAskActions } from "@zoonk/learn/reminders/reminder-offer";
import { getLoginPath } from "../auth/login-href";
import { useLearnerSummary } from "../learner/use-learner-summary";
import { getMenu } from "../menu";
import { claimStudyReminderOfferAction, updateStudyReminderAction } from "./study-reminder-actions";

/** The one ask for a daily reminder, answered inside a task's story. */
export function useReminderAskActions(): ReminderAskActions {
  const locale = useAppLocale();
  const learner = useLearnerSummary();
  const isGuest = learner.status === "ready" && learner.summary.identity.isAnonymous;

  return {
    claim: () => claimStudyReminderOfferAction({ locale }),
    signUpHref: isGuest ? getLoginPath({ locale, next: getMenu("today").url }) : null,
    turnOn: ({ channel, time }) =>
      updateStudyReminderAction({
        ...(channel === "email" ? { emailOn: true } : { pushOn: true }),
        locale,
        time,
      }),
  };
}
