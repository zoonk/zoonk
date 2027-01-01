import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getPageAlternates } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";

/** Content languages may be regional, so they're normalized to a supported app locale before next-intl builds the path. */
export function getLocalizedUrl({ href, language }: { href: string; language: string }): string {
  const locale = getSupportedLocaleFromLanguage(language);
  const pathname = getPathname({ href, locale });
  return new URL(pathname, SITE_URL).toString();
}

/** For a page about the product: its address, the same page in every language and its Markdown for AI agents. */
export function getLocalizedAlternates({ href, language }: { href: string; language: string }) {
  return getPageAlternates({
    getUrl: (locale) => getLocalizedUrl({ href, language: locale }),
    locale: language,
    locales: SUPPORTED_LOCALES,
  });
}

/** A page's address, and the same page in every language. */
export function getLanguageAlternates(page: { href: string; language: string }) {
  const { canonical, languages } = getLocalizedAlternates(page);
  return { canonical, languages };
}
