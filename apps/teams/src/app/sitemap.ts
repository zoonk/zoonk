import { getAlternates } from "@/lib/alternates";
import { SITE_PATHS } from "@/lib/site-paths";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    SITE_PATHS.map((href) => {
      const { canonical, languages } = getAlternates({ href, locale });
      return { alternates: { languages }, url: canonical };
    }),
  );
}
