"use client";

import { getRemindersSignUpHref } from "@/lib/reminders/reminders-sign-up-href";
import { updateStudyReminderAction } from "@/lib/reminders/study-reminder-actions";
import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RemindersScreen } from "@zoonk/learn/reminders/reminders-screen";

export function RemindersSettings({
  reminder,
  studyDays,
}: {
  reminder: StudyReminderView;
  studyDays: readonly number[] | null;
}) {
  const locale = useAppLocale();

  return (
    <RemindersScreen
      reminder={reminder}
      save={(change) => updateStudyReminderAction({ ...change, locale })}
      signUpHref={getRemindersSignUpHref(locale)}
      studyDays={studyDays}
      studyDaysHref="/plan?focus=adjust"
    />
  );
}
