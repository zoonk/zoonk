"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RemindersScreen } from "@zoonk/learn/reminders/reminders-screen";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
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
  const signUpHref = useSignUpHref("/settings/reminders");

  return (
    <RemindersScreen
      newsletter={
        setNewsletter && subscribed !== null
          ? { onChange: (next) => setNewsletter({ locale, subscribed: next }), subscribed }
          : undefined
      }
      reminder={reminder}
      save={(change) => updateStudyReminderAction({ ...change, locale })}
      signUpHref={signUpHref}
    />
  );
}
