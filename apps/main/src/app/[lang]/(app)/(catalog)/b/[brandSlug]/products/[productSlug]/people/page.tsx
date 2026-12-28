import { ClaimLink } from "@/components/brands/claim-link";
import { getProductStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { NoPeople } from "@zoonk/learner-web/company/profile-empties";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]/people">;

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
    href: `/b/${product.brand.slug}/products/${product.slug}/people`,
    isIndexed: false,
    language,
    title: t({
      description: "A page's title in its tab: the people behind a product. {product} is its name.",
      message: "People behind {product}",
      values: { product: product.name },
    }),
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
