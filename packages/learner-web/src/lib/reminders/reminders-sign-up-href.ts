import { type SupportedLocale } from "@zoonk/utils/locale";
import { getLoginPath } from "../auth/login-href";
import { MENU_URLS } from "../menu-urls";

/** A guest who creates an account lands on Reminders, where email is still theirs to turn on. */
export function getRemindersSignUpHref(locale: SupportedLocale): string {
  return getLoginPath({ locale, next: MENU_URLS.reminders });
}
