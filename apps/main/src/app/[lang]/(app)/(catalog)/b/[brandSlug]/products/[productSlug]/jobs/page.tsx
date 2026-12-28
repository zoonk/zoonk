import { getProductStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { NoJobs } from "@zoonk/learner-web/company/profile-empties";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]/jobs">;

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
    href: `/b/${product.brand.slug}/products/${product.slug}/jobs`,
    isIndexed: false,
    language,
    title: t({
      description:
        "A page's title in its tab: the jobs of the team that makes a product. {product} is its name.",
      message: "Jobs on {product}",
      values: { product: product.name },
    }),
  });
}

export default async function ProductJobsPage({ params }: Props) {
  const { product } = await readProduct(params);
  return product && <NoJobs name={product.name} />;
}
