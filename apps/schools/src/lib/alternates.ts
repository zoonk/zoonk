import { type PublicCode } from "@zoonk/core/schools/library/public-codes";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getMarkdownAlternate } from "@zoonk/page-markdown/site";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { SCHOOLS_URL } from "@zoonk/utils/url";

export const PAGES = [
  "/",
  "/features",
  "/features/teachers",
  "/features/students",
  "/features/families",
  "/features/principals",
  "/pricing",
  "/towns",
  "/safety",
] as const;

export type SitePath = (typeof PAGES)[number];

function getPageUrl({ href, locale }: { href: SitePath; locale: SupportedLocale }) {
  return new URL(getPathname({ href, locale }), SCHOOLS_URL).toString();
}

type PublicCodeAddress = Pick<PublicCode, "code" | "language" | "where">;

/** A code's page, by its path without the language. */
export function getCodePath({ code, where }: Omit<PublicCodeAddress, "language">) {
  return `/codes/${where}/${code}` as const;
}

/** It exists only in its curriculum's language. */
export function getCodeUrl({ language, ...at }: PublicCodeAddress): string {
  return new URL(getPathname({ href: getCodePath(at), locale: language }), SCHOOLS_URL).toString();
}

/** A page's own address, the same page in every language and its Markdown for AI agents. */
export function getAlternates({ href, locale }: { href: SitePath; locale: SupportedLocale }) {
  const canonical = getPageUrl({ href, locale });

  return {
    canonical,
    languages: {
      ...Object.fromEntries(
        SUPPORTED_LOCALES.map((language) => [language, getPageUrl({ href, locale: language })]),
      ),
      "x-default": getPageUrl({ href, locale: DEFAULT_LOCALE }),
    },
    types: getMarkdownAlternate(canonical),
  };
}
