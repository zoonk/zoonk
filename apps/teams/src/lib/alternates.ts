import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getMarkdownAlternate } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { getPageAlternates } from "@zoonk/utils/page-alternates";
import { TEAMS_URL } from "@zoonk/utils/url";
import { type LawPath } from "./laws";
import { type SitePath } from "./site-paths";

export function getAlternates({
  href,
  locale,
  locales = SUPPORTED_LOCALES,
}: {
  href: LawPath | SitePath;
  locale: SupportedLocale;
  locales?: readonly SupportedLocale[];
}) {
  const alternates = getPageAlternates({
    at: (language) => new URL(getPathname({ href, locale: language }), TEAMS_URL).toString(),
    locale,
    locales,
  });

  return { ...alternates, types: getMarkdownAlternate(alternates.canonical) };
}
