import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { readVisitedCourse } from "@/lib/visited-lesson";
import { getCourseHref } from "@zoonk/learner-web/company/lesson-href";
import { SeriesScreen } from "@zoonk/learner-web/company/series-screen";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/courses/[courseSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { found, site } = await readVisitedCourse(params);

  if (!found) {
    return { robots: { index: false } };
  }

  const { course, slugs } = found;

  return getPublicPageMetadata({
    path: `/courses/${course.slug}`,
    paths: Object.fromEntries(
      Object.entries(slugs).map(([language, slug]) => [language, `/courses/${slug}`]),
    ),
    shared: { course: course.slug },
    site,
    title: course.title,
  });
}

async function Series({ params }: Pick<Props, "params">) {
  const [{ found, isHere }, locale] = await Promise.all([
    readVisitedCourse(params),
    getAppLocale(),
  ]);

  // Its address may be on a printed poster, so a course that left opens what the company has instead.
  if (!found) {
    return redirect({ href: "/", locale });
  }

  const { course } = found;

  // One lesson has nothing to list: it plays.
  if (!isHere || course.lessons.length === 1) {
    return redirect({ href: getCourseHref({ course, home: "" }), locale });
  }

  return <SeriesScreen course={course} home="" />;
}

export default function SeriesPage({ params }: Props) {
  return (
    <Suspense>
      <Series params={params} />
    </Suspense>
  );
}
