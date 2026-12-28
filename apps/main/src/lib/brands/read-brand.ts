import "server-only";
import { getBrandProduct } from "@zoonk/core/brands/directory/get-brand-product";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

export type BrandParams = Promise<{ brandSlug: string; lang: string }>;
export type ProductParams = Promise<{ brandSlug: string; lang: string; productSlug: string }>;

/** The company at a page's address, as its layout, its tabs and their metadata all read it. */
export async function readBrand(params: BrandParams) {
  const { brandSlug, lang } = await params;
  const language = getSupportedLocaleFromLanguage(lang);
  return { brand: await getBrandProfile({ brandSlug, language }), language };
}

export async function readProduct(params: ProductParams) {
  const { brandSlug, lang, productSlug } = await params;
  const language = getSupportedLocaleFromLanguage(lang);
  return { language, product: await getBrandProduct({ brandSlug, language, productSlug }) };
}
