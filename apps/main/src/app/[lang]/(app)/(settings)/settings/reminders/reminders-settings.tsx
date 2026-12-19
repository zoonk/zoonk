"use client";

import { setNewsletterAction } from "@/lib/newsletter-actions";
import { getRemindersSignUpHref } from "@/lib/reminders/reminders-sign-up-href";
import { updateStudyReminderAction } from "@/lib/reminders/study-reminder-actions";
import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RemindersScreen } from "@zoonk/learn/reminders/reminders-screen";

export function RemindersSettings({
  reminder,
  subscribed,
}: {
  reminder: StudyReminderView;
  subscribed: boolean | null;
}) {
  const locale = useAppLocale();

  return (
    <RemindersScreen
      newsletter={
        subscribed === null
          ? undefined
          : { onChange: (next) => setNewsletterAction({ locale, subscribed: next }), subscribed }
      }
      reminder={reminder}
      save={(change) => updateStudyReminderAction({ ...change, locale })}
      signUpHref={getRemindersSignUpHref(locale)}
    />
  );
}
