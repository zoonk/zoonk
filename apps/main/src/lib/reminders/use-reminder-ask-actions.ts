"use client";

import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type ReminderAskActions } from "@zoonk/learn/reminders/reminder-offer";
import { useMemo } from "react";
import { getRemindersSignUpHref } from "./reminders-sign-up-href";
import { claimStudyReminderOfferAction, updateStudyReminderAction } from "./study-reminder-actions";

/** The one ask for a daily reminder, answered inside a task's story. */
export function useReminderAskActions(): ReminderAskActions {
  const locale = useAppLocale();
  const learner = useLearnerSummary();
  const isGuest = learner.status === "ready" && learner.summary.identity.isAnonymous;

  return useMemo(
    () => ({
      claim: () => claimStudyReminderOfferAction({ locale }),
      signUpHref: isGuest ? getRemindersSignUpHref(locale) : null,
      turnOn: ({ channel, time }) =>
        updateStudyReminderAction({
          ...(channel === "email" ? { emailOn: true } : { pushOn: true }),
          locale,
          time,
        }),
    }),
    [isGuest, locale],
  );
}
