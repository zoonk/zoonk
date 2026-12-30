import { getBrandMetadata } from "@/lib/brands/brand-metadata";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/topics/[topic]">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export { getTopicStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

/** The same lessons as the company's page, narrowed, so search engines show that one. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();

  return getBrandMetadata({
    describe: (brand) => ({
      description: brand.line,
      isIndexed: false,
      partOf: `/b/${brand.slug}`,
      title: t({
        description: "A search result's title for a brand's page. {brand} is its name.",
        message: "Learn to use {brand}",
        values: { brand: brand.name },
      }),
    }),
    params,
    tab: "/topics",
  });
}

export default function BrandTopicPage() {
  return null;
}
