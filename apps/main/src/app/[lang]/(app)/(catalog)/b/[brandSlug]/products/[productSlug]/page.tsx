import { getProductMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { CompanyLessons } from "@zoonk/learner-web/company/company-lessons";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export { getProductStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

/** A company that runs its page has this one on its own site, which search engines show instead. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();

  return getProductMetadata({
    describe: (product) => ({
      isIndexed: !product.brand.isClaimed,
      title: t({
        description: "A search result's title for a product's page. {product} is its name.",
        message: "Learn to use {product}",
        values: { product: product.name },
      }),
    }),
    params,
  });
}

export default async function ProductPage({ params }: Props) {
  const { product } = await readProduct(params);

  return (
    product && (
      <CompanyLessons
        color={product.brand.color}
        company={null}
        courses={product.courses}
        home={`/b/${product.brand.slug}`}
        lessons={product.companyCourses}
        products={[]}
        topics={[]}
        website={null}
      />
    )
  );
}
