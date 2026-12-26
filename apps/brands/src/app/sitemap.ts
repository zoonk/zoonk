import { DOC_SLUGS } from "@/docs/slugs";
import { PAGES, getAlternates } from "@/lib/alternates";
import { getDocPath } from "@zoonk/ui/lib/site-docs";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { BRANDS_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const docs = DOC_SLUGS.map((slug) => ({ url: new URL(getDocPath(slug), BRANDS_URL).toString() }));

  const pages = SUPPORTED_LOCALES.flatMap((locale) =>
    PAGES.map((href) => {
      const { canonical, languages } = getAlternates({ href, locale });
      return { alternates: { languages }, url: canonical };
    }),
  );

  return [...pages, ...docs];
}
