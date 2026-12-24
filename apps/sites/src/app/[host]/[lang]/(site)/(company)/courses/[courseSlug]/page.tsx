import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite } from "@/lib/site";
import { getAcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { CourseScreen } from "@zoonk/learner-web/company/course-screen";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/courses/[courseSlug]">;

async function readCourse(params: Props["params"]) {
  const [{ courseSlug }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const course = await getAcademyCourse({
    language,
    organizationId: site.organizationId,
    slug: courseSlug,
  });

  return { course, isHere: course?.slug === courseSlug && course.language === language, site };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course, site } = await readCourse(params);

  if (!course) {
    return { robots: { index: false } };
  }

  return getPublicPageMetadata({
    course: course.slug,
    description: course.line,
    path: `/courses/${course.slug}`,
    paths: Object.fromEntries(
      Object.entries(course.slugs).map(([language, slug]) => [language, `/courses/${slug}`]),
    ),
    site,
    title: course.title,
  });
}

async function Course({ params }: Pick<Props, "params">) {
  const [{ course, isHere, site }, locale] = await Promise.all([
    readCourse(params),
    getAppLocale(),
  ]);

  // Its address may be on a printed poster, so a course that left opens what the company has instead.
  if (!course) {
    return redirect({ href: "/", locale });
  }

  if (!isHere) {
    return redirect({
      forcePrefix: true,
      href: `/courses/${course.slug}`,
      locale: course.language,
    });
  }

  const { id, imageUrl, lessons, line, title } = course;

  return (
    <CourseScreen
      color={site.color}
      companySlug={site.slug}
      course={{ id, imageUrl, lessons, line, title }}
    />
  );
}

export default function CoursePage({ params }: Props) {
  return (
    <Suspense>
      <Course params={params} />
    </Suspense>
  );
}
