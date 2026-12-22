import { PAGES, getAlternates } from "@/lib/alternates";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    PAGES.map((href) => {
      const { canonical, languages } = getAlternates({ href, locale });
      return { alternates: { languages }, url: canonical };
    }),
  );
}
