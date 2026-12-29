import "server-only";
import { cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, companyNameTag, siteTag } from "../../cache/tags";
import { readProductParts } from "./_utils/product-parts";
import { type BrandProduct, brandSummarySchema } from "./contract";
import { getBrandProfile } from "./get-brand-profile";

/** One product of a brand anyone can open, with what people do with it. */
export async function getBrandProduct({
  brandSlug,
  language,
  productSlug,
}: {
  brandSlug: string;
  language: string;
  productSlug: string;
}): Promise<BrandProduct | null> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, companyNameTag(brandSlug));

  const brand = await getBrandProfile({ brandSlug, language });

  if (!brand) {
    return null;
  }

  cacheTag(siteTag(brand.id));
  const product = await readProductParts({ language, page: brand, productSlug });

  return product && { ...product, brand: brandSummarySchema.parse(brand) };
}
