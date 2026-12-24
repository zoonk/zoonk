import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";

/** `pnpm start` gives its build this name. `next dev` checks pages against the list, so it keeps every language. */
const isLocalBuild =
  process.env.VERCEL_ENV === "development" &&
  process.env.NODE_ENV !== "development" &&
  process.env.E2E_TESTING !== "true";

/**
 * Drawing every page in every language is most of a build. `next start` draws a page the build left
 * out on its first visit and keeps it, so `pnpm start` builds only the default language.
 */
export const BUILD_LOCALES: readonly SupportedLocale[] = isLocalBuild
  ? [DEFAULT_LOCALE]
  : SUPPORTED_LOCALES;
