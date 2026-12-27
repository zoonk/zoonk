import { type SupportedLocale } from "@zoonk/utils/locale";
import { getPathname } from "./navigation";
import { rememberLocale } from "./remember-locale";

/** The explicit link still opens the chosen language if the save fails. */
export async function switchLanguage({ href, locale }: { href: string; locale: SupportedLocale }) {
  await rememberLocale(locale);
  globalThis.location.replace(getPathname({ forcePrefix: true, href, locale }));
}
