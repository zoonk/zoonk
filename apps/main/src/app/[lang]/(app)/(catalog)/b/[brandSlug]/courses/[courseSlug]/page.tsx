import { ProfileNotFound } from "@/components/brands/profile-page";
import { getCourseShareCardStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandCourse } from "@zoonk/core/brands/directory/get-brand-course";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { CourseScreen } from "@zoonk/learner-web/company/course-screen";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/b/[brandSlug]/courses/[courseSlug]">;

/** The same for everyone; starting it reads who asks. */
export const ensureStatic = "navigation";

/** One static answer, as a course's page is, so it reads its address outside any boundary. */
export const instant = { unstable_disableValidation: true };

/** A company changes its courses any day, so each page is written on its first request. */
export function generateStaticParams() {
  return getCourseShareCardStaticParams();
}

async function readCourse(params: Props["params"]) {
  const { brandSlug, courseSlug, lang } = await params;
  const language = getSupportedLocaleFromLanguage(lang);
  const read = await getBrandCourse({ brandSlug, courseSlug, language });

  return (
    read && { ...read, isHere: read.course?.slug === courseSlug && read.language === language }
  );
}

/** The company's own page is the one search engines show: this is the same course again. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const read = await readCourse(params);

  return read?.course
    ? {
        description: read.course.line,
        robots: { follow: true, index: false },
        title: read.course.title,
      }
    : getNotFoundMetadata();
}

export default async function CompanyCoursePage({ params }: Props) {
  const [read, { lang }] = await Promise.all([readCourse(params), params]);

  if (!read) {
    return <ProfileNotFound />;
  }

  const { brand, course, isHere, language } = read;

  // A course that left the company's page opens what the company has instead.
  if (!course || !language) {
    return redirect({ href: `/b/${brand.slug}`, locale: getSupportedLocaleFromLanguage(lang) });
  }

  if (!isHere) {
    return redirect({
      forcePrefix: true,
      href: `/b/${brand.slug}/courses/${course.slug}`,
      locale: language,
    });
  }

  const { id, imageUrl, lessons, line, title } = course;

  return (
    <>
      <LearnPageBar back={{ href: `/b/${brand.slug}`, label: brand.name }} title={title} />
      <CourseScreen
        color={brand.color}
        companySlug={brand.slug}
        course={{ id, imageUrl, lessons, line, title }}
        isInApp
      />
    </>
  );
}
