import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getMarkdownAlternate } from "@zoonk/page-markdown/site";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { TEAMS_URL } from "@zoonk/utils/url";
import { type LawPath } from "./laws";
import { type SitePath } from "./site-paths";

type PublicPath = LawPath | SitePath;

function getPageUrl({ href, locale }: { href: PublicPath; locale: SupportedLocale }) {
  return new URL(getPathname({ href, locale }), TEAMS_URL).toString();
}

/** A page's own address, the same page in every language and its Markdown for AI agents. */
export function getAlternates({
  href,
  locale,
  locales = SUPPORTED_LOCALES,
}: {
  href: PublicPath;
  locale: SupportedLocale;
  locales?: readonly SupportedLocale[];
}) {
  const canonical = getPageUrl({ href, locale });

  return {
    canonical,
    languages: {
      ...Object.fromEntries(
        locales.map((language) => [language, getPageUrl({ href, locale: language })]),
      ),
      "x-default": getPageUrl({ href, locale: DEFAULT_LOCALE }),
    },
    types: getMarkdownAlternate(canonical),
  };
}
