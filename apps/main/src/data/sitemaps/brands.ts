import "server-only";
import { listPublicBrands } from "@zoonk/core/brands/directory/list-brands";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { isSitemapPage } from "./sitemap-page-ids";
import { warnIfSitemapPageIsFull } from "./sitemap-pages";

type SitemapBrand = { language: SupportedLocale; slug: string };

/**
 * A company's page is in each language it has words in, and one nobody claimed in its courses' too.
 * The directory leaves out one with nothing to learn yet, but a search for its name should find it.
 */
async function listBrandsIn(language: SupportedLocale): Promise<SitemapBrand[]> {
  const brands = await listPublicBrands({ language });

  return brands
    .filter(({ isClaimed, isListed, line }) => line !== null || (isListed && !isClaimed))
    .map(({ slug }) => ({ language, slug }));
}

export async function listSitemapBrands(page: number): Promise<SitemapBrand[]> {
  if (!isSitemapPage({ page, resource: "brands" })) {
    return [];
  }

  const lists = await Promise.all(SUPPORTED_LOCALES.map((language) => listBrandsIn(language)));
  const brands = lists.flat();
  warnIfSitemapPageIsFull({ page, resource: "brands", rows: brands.length });
  return brands;
}
