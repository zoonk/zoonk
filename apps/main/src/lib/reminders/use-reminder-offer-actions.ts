"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getRemindersSignUpHref } from "./reminders-sign-up-href";
import {
  claimStudyReminderOfferAction,
  getStudyReminderAction,
  updateStudyReminderAction,
} from "./study-reminder-actions";

export function useReminderOfferActions() {
  const locale = useAppLocale();

  return {
    claim: () => claimStudyReminderOfferAction({ locale }),
    load: getStudyReminderAction,
    setEmailReminder: ({ on, time }: { on: boolean; time: string }) =>
      updateStudyReminderAction({ emailOn: on, locale, time }),
    signUpHref: getRemindersSignUpHref(locale),
  };
}
