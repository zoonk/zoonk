import { getLoginPath } from "@/lib/auth/login-href";
import { getMenu } from "@/lib/menu";
import { type SupportedLocale } from "@zoonk/utils/locale";

/** A guest who creates an account lands on Reminders, where email is still theirs to turn on. */
export function getRemindersSignUpHref(locale: SupportedLocale): string {
  return getLoginPath({ locale, next: getMenu("reminders").url });
}
