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

/** A page's address, and the same page in every language. */
export function getLanguageAlternates({ href, language }: { href: string; language: string }) {
  return getPageAlternates({
    at: (locale) => getLocalizedUrl({ href, language: locale }),
    locale: getSupportedLocaleFromLanguage(language),
    locales: SUPPORTED_LOCALES,
  });
}

/** For a page about the product: its address, the same page in every language and its Markdown for AI agents. */
export function getLocalizedAlternates({ href, language }: { href: string; language: string }) {
  const alternates = getLanguageAlternates({ href, language });
  return { ...alternates, types: getMarkdownAlternate(alternates.canonical) };
}
