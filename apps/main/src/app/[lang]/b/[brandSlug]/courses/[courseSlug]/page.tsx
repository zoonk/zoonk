import { CompanyScreen } from "@/components/brands/company-screen";
import { getCourseShareCardStaticParams } from "@/data/catalog/catalog-static-params";
import { getAcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { CourseScreen } from "@zoonk/learner-web/company/course-screen";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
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
  const brand = await getBrandProfile({ brandSlug, language });

  // Nothing of a page nobody claimed shows, its courses included.
  if (brand?.kind !== "company") {
    return null;
  }

  const course = await getAcademyCourse({ language, organizationId: brand.id, slug: courseSlug });
  return { brand, course, isHere: course?.slug === courseSlug && course.language === language };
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

/** One of a company's courses, as its own page shows it, with nobody leaving zoonk.com. */
export default async function CompanyCoursePage({ params }: Props) {
  const [read, { lang }] = await Promise.all([readCourse(params), params]);

  if (!read) {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const { brand, course, isHere } = read;

  // A course that left the company's page opens what the company has instead.
  if (!course) {
    return redirect({ href: `/b/${brand.slug}`, locale: getSupportedLocaleFromLanguage(lang) });
  }

  if (!isHere) {
    return redirect({
      forcePrefix: true,
      href: `/b/${brand.slug}/courses/${course.slug}`,
      locale: course.language,
    });
  }

  const { id, imageUrl, lessons, line, title } = course;

  return (
    <CompanyScreen company={brand}>
      <LearnerProvider>
        <div className={cn("bg-background flex min-h-dvh flex-col", FRAME_GUTTER_CLASS)}>
          <header className="flex h-16 shrink-0 items-center px-(--page-gutter) lg:px-8">
            <CompanyHomeLink className="text-base" />
          </header>
          <CourseScreen
            color={brand.color}
            companySlug={brand.slug}
            course={{ id, imageUrl, lessons, line, title }}
          />
        </div>
      </LearnerProvider>
    </CompanyScreen>
  );
}
