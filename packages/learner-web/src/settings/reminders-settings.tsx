"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RemindersScreen } from "@zoonk/learn/reminders/reminders-screen";
import { getLoginPath } from "../lib/auth/login-href";
import { getMenu } from "../lib/menu";
import { updateStudyReminderAction } from "../lib/reminders/study-reminder-actions";

export type SetNewsletter = (input: { locale: string; subscribed: boolean }) => Promise<boolean>;

export function RemindersSettings({
  reminder,
  setNewsletter,
  subscribed,
}: {
  reminder: StudyReminderView;
  setNewsletter?: SetNewsletter;
  subscribed: boolean | null;
}) {
  const locale = useAppLocale();

  return (
    <RemindersScreen
      newsletter={
        setNewsletter && subscribed !== null
          ? { onChange: (next) => setNewsletter({ locale, subscribed: next }), subscribed }
          : undefined
      }
      reminder={reminder}
      save={(change) => updateStudyReminderAction({ ...change, locale })}
      signUpHref={getLoginPath({ locale, next: getMenu("reminders").url })}
    />
  );
}
