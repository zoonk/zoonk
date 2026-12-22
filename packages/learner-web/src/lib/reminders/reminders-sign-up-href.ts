import { type SupportedLocale } from "@zoonk/utils/locale";
import { getLoginPath } from "../auth/login-href";
import { getMenu } from "../menu";

/** A guest who creates an account lands on Reminders, where email is still theirs to turn on. */
export function getRemindersSignUpHref(locale: SupportedLocale): string {
  return getLoginPath({ locale, next: getMenu("reminders").url });
}
