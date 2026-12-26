import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getMarkdownAlternate } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getPageAlternates } from "@zoonk/utils/page-alternates";
import { SITE_URL } from "@zoonk/utils/url";

/** Content languages may be regional, so they're normalized to a supported app locale before next-intl builds the path. */
export function getLocalizedUrl({ href, language }: { href: string; language: string }): string {
  const locale = getSupportedLocaleFromLanguage(language);
  const pathname = getPathname({ href, locale });
  return new URL(pathname, SITE_URL).toString();
}

/** For a page about the product, which is in every language and has its Markdown for AI agents. */
export function getLocalizedAlternates({ href, language }: { href: string; language: string }) {
  const alternates = getPageAlternates({
    at: (locale) => getLocalizedUrl({ href, language: locale }),
    locale: getSupportedLocaleFromLanguage(language),
    locales: SUPPORTED_LOCALES,
  });

  return { ...alternates, types: getMarkdownAlternate(alternates.canonical) };
}
