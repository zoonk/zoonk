import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { updateStudyReminderAction } from "@zoonk/learner-web/lib/reminders/study-reminder-actions";
import { safeAsync } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { rememberLocale } from "./remember-locale";

/** The explicit link still opens the chosen language if either save fails. */
export async function switchLanguage({ href, locale }: { href: string; locale: SupportedLocale }) {
  await Promise.all([
    rememberLocale(locale),
    safeAsync(() => updateStudyReminderAction({ locale })),
  ]);

  globalThis.location.replace(getPathname({ forcePrefix: true, href, locale }));
}
