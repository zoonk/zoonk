import { getAppLocale } from "@/i18n/locale";
import { getCategoryMeta, getCategoryNames, getCategoryTitles } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { LIST_COURSES_LIMIT, listCourses } from "@zoonk/core/courses/list-courses";
import { type CourseCategory } from "@zoonk/utils/categories";
import { type Metadata } from "next";
import { lang } from "next/root-params";
import { CourseListClient } from "./course-list-client";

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
export async function CategoryCoursesPage({ category }: { category: CourseCategory }) {
  const language = await getAppLocale();
  const subjectNames = await getCategoryNames();
  const courses = await listCourses({ category, language });

  return (
    <CourseListClient
      category={category}
      initialCourses={courses}
      language={language}
      limit={LIST_COURSES_LIMIT}
      subjectNames={subjectNames}
    />
  );
}
