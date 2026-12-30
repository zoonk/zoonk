import { getBrandStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandMetadata } from "@/lib/brands/brand-metadata";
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
  const t = await getExtracted();

  return getBrandMetadata({
    describe: (brand) => {
      const isOnlyWorkplace =
        !brand.isClaimed && brand.allCourses.length === 0 && brand.products.length === 0;

      return {
        description:
          brand.line ??
          t(
            "Say what you want to do with {brand}, and get a short plan of lessons for it. Start free.",
            { brand: brand.name },
          ),
        isIndexed: !isOnlyWorkplace && (brand.allCourses.length > 0 || brand.line !== null),
        title: isOnlyWorkplace
          ? brand.name
          : t({
              description: "A search result's title for a brand's page. {brand} is its name.",
              message: "Learn to use {brand}",
              values: { brand: brand.name },
            }),
      };
    },
    params,
  });
}

/** The courses are its layout's, which stays as someone goes between the topics. */
export default function BrandCoursesPage() {
  return null;
}
