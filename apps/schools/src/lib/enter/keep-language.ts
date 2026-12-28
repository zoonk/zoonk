import "server-only";
import { LOCALE_COOKIE_MAX_AGE } from "@zoonk/learner-web/i18n/routing";
import { LOCALE_COOKIE, type SupportedLocale } from "@zoonk/utils/locale";
import { cookies } from "next/headers";

/**
 * Whoever never picked a language goes on in the one their invitation opened in, which is their school's, and not in
 * their browser's.
 */
export async function keepLanguage(locale: SupportedLocale): Promise<void> {
  const jar = await cookies();

  if (!jar.has(LOCALE_COOKIE)) {
    jar.set(LOCALE_COOKIE, locale, {
      httpOnly: true,
      maxAge: LOCALE_COOKIE_MAX_AGE,
      path: "/",
      sameSite: "lax",
      secure: true,
    });
  }
}
