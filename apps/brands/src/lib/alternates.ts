import { getPathname } from "@/i18n/navigation";
import { getMarkdownAlternate } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { getPageAlternates } from "@zoonk/utils/page-alternates";
import { BRANDS_URL } from "@zoonk/utils/url";

export const PAGES = ["/", "/pricing", "/terms"] as const;

type Page = (typeof PAGES)[number];

export function getAlternates({ href, locale }: { href: Page; locale: SupportedLocale }) {
  const alternates = getPageAlternates({
    at: (language) => new URL(getPathname({ href, locale: language }), BRANDS_URL).toString(),
    locale,
    locales: SUPPORTED_LOCALES,
  });

  return { ...alternates, types: getMarkdownAlternate(alternates.canonical) };
}
