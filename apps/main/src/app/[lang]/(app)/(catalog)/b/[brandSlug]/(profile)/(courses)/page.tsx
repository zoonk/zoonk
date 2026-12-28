import { getBrandStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readBrand } from "@/lib/brands/read-brand";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]">;

/** The same for everyone, so a missing brand answers a real 404; Follow reads the learner in the browser. */
export const ensureStatic = "navigation";

/** One static answer, as a course's page is, so it reads its address outside any boundary. */
export const instant = { unstable_disableValidation: true };

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return getBrandStaticParams(params.lang);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand, language } = await readBrand(params);

  if (!brand) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return getBrandPageMetadata({
    description:
      brand.line ??
      t(
        "Say what you want to do with {brand}, and get a short plan of lessons for it. Start free.",
        { brand: brand.name },
      ),
    href: `/b/${brand.slug}`,
    isIndexed: brand.allCourses.length > 0 || brand.line !== null,
    language,
    title: t({
      description: "A search result's title for a brand's page. {brand} is its name.",
      message: "Learn to use {brand}",
      values: { brand: brand.name },
    }),
  });
}

/** The courses are its layout's, which stays as someone goes between the topics. */
export default function BrandCoursesPage() {
  return null;
}
