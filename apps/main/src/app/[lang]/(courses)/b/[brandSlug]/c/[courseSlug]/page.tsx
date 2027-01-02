import { PublicNotFound } from "@/components/public/public-not-found";
import { getCourseStaticParams } from "@/data/catalog/catalog-static-params";
import { type LibraryCourseRoute, resolveCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseShareCardImage } from "@/lib/metadata/share-card-image";
import { getCourseUrl } from "@/lib/public/public-canonical";
import { parseCourseSearchText } from "@zoonk/core/courses/course-landing-page";
import { listCourseEditionLinks } from "@zoonk/core/courses/list-published-course-editions";
import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { getExamPage } from "@zoonk/core/exams/page/get-exam-page";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { getContentLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { LibraryCoursePage } from "./library-course-page";

type Props = PageProps<"/[lang]/b/[brandSlug]/c/[courseSlug]">;

/**
 * The same for everyone; the learner's own bits are read in the browser. Written whole before it's
 * served, so a missing course answers a real 404.
 */
export const ensureStatic = "navigation";

/**
 * The page is all one static answer, so it reads its address outside any boundary: inside one, its
 * skeleton would ship in the HTML, and a slow first visit would show it. Links prefetch it in full,
 * so a tap is still instant without the check.
 */
export const instant = { unstable_disableValidation: true };

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return getCourseStaticParams(params.lang);
}

/** Editions in other languages have their own slugs, so each is listed as an explicit alternate. */
async function getEditionAlternates(courseId: string): Promise<Record<string, string>> {
  const editions = await listCourseEditionLinks(courseId);

  return Object.fromEntries(
    editions.map((edition) => [
      getSupportedLocaleFromLanguage(edition.language),
      getCourseUrl(edition),
    ]),
  );
}

/** The year every job, phase or paper with a known day is held in. */
function findExamYear({ examDate, jobs }: ExamPage): string | null {
  const days = [examDate, ...jobs.map((job) => job.examDate)].filter((day) => day !== null);
  const [year, ...others] = new Set(days.map((day) => String(new Date(day).getUTCFullYear())));
  return others.length === 0 ? (year ?? null) : null;
}

/** What people type to find the page; an exam's year with it, which candidates search by. */
async function getSearchText(course: LibraryCourseRoute["course"], locale: string) {
  const search = parseCourseSearchText(course.landingPage);

  if (!search) {
    return null;
  }

  const [t, exam] = await Promise.all([getExtracted({ locale }), getExamPage(course)]);
  const year = exam && findExamYear(exam);

  return {
    description: t({
      description:
        "A course page's description in search results. {description} is one or two whole sentences on what the course teaches.",
      message: "{description} Start free.",
      values: { description: search.description },
    }),
    title: year
      ? t({
          description:
            "[exam-year] An exam page's title in search results: {title} is a whole phrase such as “SAT Prep Course Online”, and {year} the next exam's, such as 2027. Put the year where people in your country type it.",
          message: "{title} {year}",
          values: { title: search.title, year },
        })
      : search.title,
  };
}

/** What search results say of a course nobody has written search text for. */
async function getPlainDescription(course: LibraryCourseRoute["course"], locale: string) {
  const t = await getExtracted({ locale });

  if (course.description) {
    return t(
      "{description} An online course in short lessons, with a study plan that starts from what you already know. Start free.",
      { description: course.description },
    );
  }

  return course.format === "exam"
    ? t({
        description:
          "An exam page's description in search results. {course} is the exam's name, such as “SAT” or “ENEM”. In Portuguese such an exam can also be a “concurso”, so write a line that fits both.",
        message:
          "Get ready for {course} online: short lessons on what the exam asks, and a study plan that starts from what you already know. Start free.",
        values: { course: course.title },
      })
    : t(
        "Learn {course} online in short lessons, with a study plan that starts from what you already know. Start free.",
        { course: course.title },
      );
}

async function getLibraryCourseMetadata({
  locale,
  params,
  route,
}: {
  locale: string;
  params: { brandSlug: string; courseSlug: string };
  route: LibraryCourseRoute;
}): Promise<Metadata> {
  const { course } = route;
  const contentLocale = getContentLocale(course.language);

  const t = await getExtracted({ locale: contentLocale ?? locale });

  const [languages, description, search] = await Promise.all([
    getEditionAlternates(course.id),
    getPlainDescription(course, contentLocale ?? locale),
    getSearchText(course, contentLocale ?? locale),
  ]);

  return {
    alternates: { canonical: getCourseUrl({ ...params, language: course.language }), languages },
    description,
    openGraph: { images: [getCourseShareCardImage({ course, params })] },
    robots: { follow: true, index: route.isListed && contentLocale === locale },
    title:
      course.format === "exam"
        ? t({
            description:
              "A search result's title for an exam's page. {course} is the exam's name, such as “SAT” or “ENEM”. Use the words people in your country type when they look for help studying for an exam.",
            message: "{course} prep: study plan and lessons",
            values: { course: course.title },
          })
        : t({
            description:
              "A search result's title for a course's page. {course} is the course's name. Use the words people in your country type when they look for a course on the internet.",
            message: "Learn {course}: online course",
            values: { course: course.title },
          }),
    ...search,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveCourseRoute(routeParams);

  if (route.kind === "notFound") {
    return getNotFoundMetadata();
  }

  return route.kind === "redirect"
    ? {}
    : getLibraryCourseMetadata({ locale: lang, params: routeParams, route });
}

export default async function CoursePage({ params }: Props) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveCourseRoute(routeParams);

  if (route.kind === "notFound") {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  if (route.kind === "redirect") {
    return permanentRedirect({ href: route.href, locale });
  }

  return <LibraryCoursePage locale={locale} params={routeParams} route={route} />;
}
