import { getBrandMetadata } from "@/lib/brands/brand-metadata";
import { readBrand } from "@/lib/brands/read-brand";
import { ProductRows } from "@zoonk/learner-web/company/product-rows";
import { NoProducts } from "@zoonk/learner-web/company/profile-empties";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export { getBrandTabStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();

  return getBrandMetadata({
    describe: (brand) => ({
      description: brand.line,
      isIndexed: brand.products.length > 0,
      title: t({
        description: "A search result's title for the list of what a company makes.",
        message: "Products from {brand}",
        values: { brand: brand.name },
      }),
    }),
    params,
    tab: "/products",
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
