import { getPathname } from "@/i18n/navigation";
import { getMarkdownAlternate } from "@zoonk/page-markdown/site";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { BRANDS_URL } from "@zoonk/utils/url";

export const PAGES = ["/", "/pricing", "/terms"] as const;

type Page = (typeof PAGES)[number];

function getPageUrl({ href, locale }: { href: Page; locale: SupportedLocale }) {
  return new URL(getPathname({ href, locale }), BRANDS_URL).toString();
}

/** A page's own address, the same page in every language and its Markdown for AI agents. */
export function getAlternates({ href, locale }: { href: Page; locale: SupportedLocale }) {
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
