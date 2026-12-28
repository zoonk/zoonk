import { getBrandTabStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readBrand } from "@/lib/brands/read-brand";
import { ProductRows } from "@zoonk/learner-web/company/product-rows";
import { NoProducts } from "@zoonk/learner-web/company/profile-empties";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getBrandTabStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand, language } = await readBrand(params);

  if (!brand) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return getBrandPageMetadata({
    description: brand.line,
    href: `/b/${brand.slug}/products`,
    isIndexed: brand.products.length > 0,
    language,
    title: t({
      description: "A search result's title for the list of what a company makes.",
      message: "Products from {brand}",
      values: { brand: brand.name },
    }),
  });
}

export default async function BrandProductsPage({ params }: Props) {
  const { brand } = await readBrand(params);

  if (!brand) {
    return null;
  }

  return brand.products.length > 0 ? (
    <ProductRows home={`/b/${brand.slug}`} products={brand.products} />
  ) : (
    <NoProducts />
  );
}
