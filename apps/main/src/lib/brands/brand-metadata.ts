import "server-only";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type BrandProduct, type BrandProfile } from "@zoonk/core/brands/directory/contract";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { type BrandParams, type ProductParams, readBrand, readProduct } from "./read-brand";

type PageWords = {
  description?: string | null;
  /** False for a page with nothing on it yet, and for one search engines show elsewhere. */
  isIndexed: boolean;
  /** The page this one is a part of, for one that only narrows it. */
  partOf?: string;
  title: string;
};

function toMetadata({
  description,
  href,
  isIndexed,
  language,
  partOf,
  title,
}: PageWords & { href: string; language: string }): Metadata {
  return {
    alternates: { canonical: getLocalizedUrl({ href: partOf ?? href, language }) },
    description: description ?? undefined,
    robots: { follow: true, index: isIndexed },
    title,
  };
}

/** A company's page or one of its tabs (`tab`, such as `/jobs`), at its own address. */
export async function getBrandMetadata({
  describe,
  params,
  tab = "",
}: {
  describe: (brand: BrandProfile) => PageWords | Promise<PageWords>;
  params: BrandParams;
  tab?: string;
}): Promise<Metadata> {
  const { brand, language } = await readBrand(params);

  return brand
    ? toMetadata({ ...(await describe(brand)), href: `/b/${brand.slug}${tab}`, language })
    : getNotFoundMetadata();
}

/** The same for one of its products, which says what it is wherever its tabs say nothing else. */
export async function getProductMetadata({
  describe,
  params,
  tab = "",
}: {
  describe: (product: BrandProduct) => PageWords;
  params: ProductParams;
  tab?: string;
}): Promise<Metadata> {
  const { language, product } = await readProduct(params);

  if (!product) {
    return getNotFoundMetadata();
  }

  const href = `/b/${product.brand.slug}/products/${product.slug}${tab}`;
  return toMetadata({ description: product.line, ...describe(product), href, language });
}
