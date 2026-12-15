import { CatalogIndexPage } from "@/components/catalog-site/catalog-index";
import { getCategoryMeta, getCategoryTitles } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { type CourseCategory } from "@zoonk/utils/categories";
import { type Metadata } from "next";
import { lang } from "next/root-params";

export async function getCategoryPageMetadata(category: CourseCategory): Promise<Metadata> {
  const language = await lang();
  const href = `/courses/${category}`;

  const [meta, titles] = await Promise.all([
    getCategoryMeta({ category }),
    getCategoryTitles(language),
  ]);

  return {
    ...meta,
    alternates: { canonical: getLocalizedUrl({ href, language }) },
    openGraph: getPageShareCardImage({ alt: titles[category] ?? "", href, locale: language }),
    robots: { follow: true, index: true },
  };
}

/** Each category is its own static route handing its name here (`static-value-routes.test.ts`). */
export function CategoryCoursesPage({ category }: { category: CourseCategory }) {
  return <CatalogIndexPage category={category} />;
}
