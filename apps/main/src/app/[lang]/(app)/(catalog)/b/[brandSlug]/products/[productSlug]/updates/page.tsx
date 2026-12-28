import { getProductMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { NoUpdates } from "@zoonk/learner-web/company/profile-empties";
import { UpdateRows } from "@zoonk/learner-web/company/update-rows";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]/updates">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export { getProductStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();

  return getProductMetadata({
    describe: (product) => ({
      isIndexed: product.updates.length > 0 && !product.brand.isClaimed,
      title: t({
        description: "A search result's title for what's new in a product. {product} is its name.",
        message: "What’s new in {product}",
        values: { product: product.name },
      }),
    }),
    params,
    tab: "/updates",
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
