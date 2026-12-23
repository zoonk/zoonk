import { CatalogIndexPage } from "@/components/catalog-site/catalog-index";
import { PublicNotFound } from "@/components/public/public-not-found";
import { getCategoryMeta, getCategoryTitles } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { COURSE_CATEGORIES, isValidCategory } from "@zoonk/utils/categories";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/courses/[category]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return COURSE_CATEGORIES.map((category) => ({ category }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, lang } = await params;

  if (!isValidCategory(category)) {
    return getNotFoundMetadata();
  }

  const href = `/courses/${category}`;

  const [meta, titles] = await Promise.all([
    getCategoryMeta({ category }),
    getCategoryTitles(lang),
  ]);

  return {
    ...meta,
    alternates: { canonical: getLocalizedUrl({ href, language: lang }) },
    openGraph: getPageShareCardImage({ alt: titles[category] ?? "", href, locale: lang }),
    robots: { follow: true, index: true },
  };
}

export default async function CategoryCourses({ params }: Props) {
  const { category } = await params;

  if (!isValidCategory(category)) {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  return <CatalogIndexPage category={category} />;
}
