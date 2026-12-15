import { getFormattingLocale } from "@zoonk/utils/locale";
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// next-intl reads the formatting locale; URLs and language picks use the public locale.
// Only rememberLocale saves language choices, so navigation must not save es-MX in the cookie.
export const navigation = createNavigation({
  ...routing,
  defaultLocale: getFormattingLocale(routing.defaultLocale),
  localeCookie: false,
  localePrefix: {
    mode: "as-needed",
    prefixes: Object.fromEntries(
      routing.locales.map((locale) => [getFormattingLocale(locale), `/${locale}` as const]),
    ),
  },
  locales: routing.locales.map(getFormattingLocale),
});
