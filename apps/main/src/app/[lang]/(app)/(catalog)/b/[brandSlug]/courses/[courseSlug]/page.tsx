import { ProfileNotFound } from "@/components/brands/profile-page";
import { getCourseShareCardStaticParams } from "@/data/catalog/catalog-static-params";
import { readBrand } from "@/lib/brands/read-brand";
import { findCompanyCourse } from "@zoonk/core/brands/lessons/company-courses";
import { isCourse } from "@zoonk/core/brands/lessons/course-lessons";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { CourseScreen } from "@zoonk/learner-web/company/course-screen";
import { getCourseHref } from "@zoonk/learner-web/company/lesson-href";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/b/[brandSlug]/courses/[courseSlug]">;

export const ensureStatic = "navigation";

/** One static answer, as a course's page is, so it reads its address outside any boundary. */
export const instant = { unstable_disableValidation: true };

/** A company changes its lessons any day, so each page is written on its first request. */
export function generateStaticParams() {
  return getCourseShareCardStaticParams();
}

async function readCourse(params: Props["params"]) {
  const [{ courseSlug }, { brand, language }] = await Promise.all([params, readBrand(params)]);

  const found = brand?.isClaimed
    ? await findCompanyCourse({ language, organizationId: brand.id, slug: courseSlug })
    : null;

  return {
    brand,
    course: found?.course ?? null,
    isHere: found?.course.slug === courseSlug,
    language,
  };
}

/** The company's own page is the one search engines show: these are the same lessons again. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course } = await readCourse(params);

  return course
    ? { robots: { follow: true, index: false }, title: course.title }
    : getNotFoundMetadata();
}

export default async function CompanyCoursePage({ params }: Props) {
  const { brand, course, isHere, language } = await readCourse(params);

  if (!brand) {
    return <ProfileNotFound />;
  }

  const home = `/b/${brand.slug}`;

  // A course that left the company's page opens what the company has instead.
  if (!course) {
    return redirect({ href: home, locale: language });
  }

  // One lesson has nothing to list: it plays.
  if (!isHere || !isCourse(course)) {
    return redirect({ href: getCourseHref({ course, home }), locale: language });
  }

  return (
    <>
      <LearnPageBar back={{ href: home, label: brand.name }} title={course.title} />
      <CourseScreen course={course} home={home} isInApp />
    </>
  );
}
