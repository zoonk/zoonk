import { getProductStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { NoUpdates } from "@zoonk/learner-web/company/profile-empties";
import { UpdateRows } from "@zoonk/learner-web/company/update-rows";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]/updates">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getProductStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { language, product } = await readProduct(params);

  if (!product) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return getBrandPageMetadata({
    description: product.line,
    href: `/b/${product.brand.slug}/products/${product.slug}/updates`,
    isIndexed: product.updates.length > 0 && !product.brand.isClaimed,
    language,
    title: t({
      description: "A search result's title for what's new in a product. {product} is its name.",
      message: "What’s new in {product}",
      values: { product: product.name },
    }),
  });
}

export default async function ProductUpdatesPage({ params }: Props) {
  const { product } = await readProduct(params);

  if (!product) {
    return null;
  }

  return product.updates.length > 0 ? (
    <UpdateRows
      updates={product.updates.map(({ courseSlug, ...update }) => ({
        ...update,
        href: courseSlug ? `/b/${product.brand.slug}/c/${courseSlug}` : undefined,
      }))}
    />
  ) : (
    <NoUpdates name={product.name} />
  );
}
