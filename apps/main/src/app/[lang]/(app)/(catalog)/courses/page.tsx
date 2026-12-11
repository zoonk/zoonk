import { getAppLocale } from "@/i18n/locale";
import { getCatalogTitle, getCategoryNames } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { LIST_COURSES_LIMIT, listCourses } from "@zoonk/core/courses/list-courses";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { CourseListClient } from "./course-list-client";

export async function generateMetadata(): Promise<Metadata> {
  const language = await lang();
  const [t, title] = await Promise.all([getExtracted(), getCatalogTitle(language)]);

  return {
    alternates: { canonical: getLocalizedUrl({ href: "/courses", language }) },
    description: t(
      "Online courses to learn with AI: science, math, languages, exam prep and more. Pick one and get your own study plan, in short interactive lessons. Start free.",
    ),
    openGraph: getPageShareCardImage({ alt: title, href: "/courses", locale: language }),
    robots: { follow: true, index: true },
    title: t({
      description: "A search result's title for the list of every course.",
      message: "Online courses with your own study plan",
    }),
  };
}

export default async function Courses() {
  const locale = await getAppLocale();
  const subjectNames = await getCategoryNames();
  const courses = await listCourses({ language: locale });

  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/courses/page.tsx" />
      <CourseListClient
        initialCourses={courses}
        language={locale}
        limit={LIST_COURSES_LIMIT}
        subjectNames={subjectNames}
      />
    </>
  );
}
