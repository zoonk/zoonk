import { PAGES, getAlternates, getCodeUrl } from "@/lib/alternates";
import { listPublicCodes } from "@zoonk/core/schools/library/public-codes";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type MetadataRoute } from "next";

/** Every public page in every language, and each written code in its curriculum's own. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const codes = await listPublicCodes();

  const pages = SUPPORTED_LOCALES.flatMap((locale) =>
    PAGES.map((href) => {
      const { canonical, languages } = getAlternates({ href, locale });
      return { alternates: { languages }, url: canonical };
    }),
  );

  return [...pages, ...codes.map((code) => ({ url: getCodeUrl(code) }))];
}
