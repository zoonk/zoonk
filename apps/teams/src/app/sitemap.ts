import { getAlternates } from "@/lib/alternates";
import { getLawLocales, getLawPath } from "@/lib/laws";
import { SITE_PATHS } from "@/lib/site-paths";
import { lawCards } from "@zoonk/core/requirements/requirements";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    ...SITE_PATHS.map((href) => ({ href, locales: SUPPORTED_LOCALES })),
    ...lawCards.map((card) => ({ href: getLawPath(card), locales: getLawLocales(card) })),
  ];

  return pages.flatMap(({ href, locales }) =>
    locales.map((locale) => {
      const { canonical, languages } = getAlternates({ href, locale, locales });
      return { alternates: { languages }, url: canonical };
    }),
  );
}
