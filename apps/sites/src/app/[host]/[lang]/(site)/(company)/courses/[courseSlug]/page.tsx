import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { readVisitedCourse } from "@/lib/visited-course";
import { getTeamFirstLesson } from "@zoonk/core/brands/academy/first-lesson";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { CourseScreen } from "@zoonk/learner-web/company/course-screen";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/courses/[courseSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course, site } = await readVisitedCourse(params);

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
    readVisitedCourse(params),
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

  const { id, imageUrl, lessons, line, slug, title } = course;
  const isTrying = isPrivateSite(site);
  const lesson = isTrying ? await getTeamFirstLesson({ courseId: id }) : null;
  const canTry = lesson?.status === "ready" || lesson?.status === "writing";

  return (
    <CourseScreen
      color={site.color}
      companySlug={site.slug}
      course={{ id, imageUrl, lessons, line, title }}
      {...(isTrying && { tryHref: canTry ? `/courses/${slug}/try` : null })}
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
