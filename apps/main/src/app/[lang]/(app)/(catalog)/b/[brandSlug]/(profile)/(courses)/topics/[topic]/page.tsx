import { getTopicStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readBrand } from "@/lib/brands/read-brand";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/topics/[topic]">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getTopicStaticParams();
}

/** The same courses as the company's page, narrowed, so search engines show that one. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ brand, language }, { topic }] = await Promise.all([readBrand(params), params]);

  if (!brand) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return getBrandPageMetadata({
    canonical: `/b/${brand.slug}`,
    description: brand.line,
    href: `/b/${brand.slug}/topics/${topic}`,
    isIndexed: false,
    language,
    title: t({
      description: "A search result's title for a brand's page. {brand} is its name.",
      message: "Learn to use {brand}",
      values: { brand: brand.name },
    }),
  });
}

export default function BrandTopicPage() {
  return null;
}
