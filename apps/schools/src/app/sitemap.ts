import { PAGES, getAlternates, getCodeUrl } from "@/lib/alternates";
import { listPublicCodes } from "@zoonk/core/schools/library/public-codes";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { listSitemapPages } from "@zoonk/utils/page-alternates";
import { type MetadataRoute } from "next";

/** Every public page in every language, and each written code in its curriculum's own. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const codes = await listPublicCodes();

  const pages = listSitemapPages({ getAlternates, locales: SUPPORTED_LOCALES, pages: PAGES });

  return [...pages, ...codes.map((code) => ({ url: getCodeUrl(code) }))];
}
