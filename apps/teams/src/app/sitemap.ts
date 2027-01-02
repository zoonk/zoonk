import { DOC_SLUGS } from "@/docs/slugs";
import { getAlternates } from "@/lib/alternates";
import { getLawLocales, getLawPath } from "@/lib/laws";
import { SITE_PATHS } from "@/lib/site-paths";
import { lawCards } from "@zoonk/core/requirements/requirements";
import { getDocPath } from "@zoonk/ui/lib/site-docs";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { TEAMS_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    ...SITE_PATHS.map((href) => ({ href, locales: SUPPORTED_LOCALES })),
    ...lawCards.map((card) => ({ href: getLawPath(card), locales: getLawLocales(card) })),
  ];

  const guides = DOC_SLUGS.map((slug) => ({
    url: new URL(getDocPath(slug), TEAMS_URL).toString(),
  }));

  const translated = pages.flatMap(({ href, locales }) =>
    locales.map((locale) => {
      const { canonical, languages } = getAlternates({ href, locale, locales });
      return { alternates: { languages }, url: canonical };
    }),
  );

  return [...translated, ...guides];
}
