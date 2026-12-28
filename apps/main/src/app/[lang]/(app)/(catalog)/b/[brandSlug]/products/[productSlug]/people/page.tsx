import { ClaimLink } from "@/components/brands/claim-link";
import { getProductMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { NoPeople } from "@zoonk/learner-web/company/profile-empties";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]/people">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export { getProductStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();

  return getProductMetadata({
    describe: (product) => ({
      isIndexed: false,
      title: t({
        description: "A page's title in its tab: who works on a product. {product} is its name.",
        message: "People who make {product}",
        values: { product: product.name },
      }),
    }),
    params,
    tab: "/people",
  });
}

export default async function ProductPeoplePage({ params }: Props) {
  const { product } = await readProduct(params);

  return (
    product && (
      <NoPeople
        action={!product.brand.isClaimed && <ClaimLink />}
        isClaimed={product.brand.isClaimed}
        name={product.brand.name}
      />
    )
  );
}
