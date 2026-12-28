import { getProductStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { ProductUses } from "@zoonk/learner-web/company/product-uses";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getProductStaticParams();
}

/** A company that runs its page has this one on its own site, which search engines show instead. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { language, product } = await readProduct(params);

  if (!product) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return getBrandPageMetadata({
    description: product.line,
    href: `/b/${product.brand.slug}/products/${product.slug}`,
    isIndexed: !product.brand.isClaimed,
    language,
    title: t({
      description: "A search result's title for a product's page. {product} is its name.",
      message: "Learn to use {product}",
      values: { product: product.name },
    }),
  });
}

export default async function ProductPage({ params }: Props) {
  const { product } = await readProduct(params);

  return (
    product && (
      <ProductUses
        color={product.brand.color}
        home={`/b/${product.brand.slug}`}
        product={product}
      />
    )
  );
}
