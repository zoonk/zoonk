import "server-only";
import { getPathname } from "@/i18n/navigation";
import { getDefaultChapterImage } from "@/lib/catalog/default-images";
import { getCategoryNames } from "@/lib/categories/category";
import { getCourse } from "@zoonk/core/courses/get-course-by-slug";
import { getPublicLibraryCourse } from "@zoonk/core/library/courses/get-library-course";
import { decodeRouteParam } from "@zoonk/core/navigation/decode-route-param";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { isValidCategory } from "@zoonk/utils/categories";
import { DEFAULT_LOCALE, getSupportedLocaleFromLanguage, isValidLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { cacheLife } from "next/cache";
import {
  type CatalogSubjectChip,
  answerShareCard,
  createCatalogOpenGraphImage,
  readShareCard,
} from "./catalog-opengraph-image";
import { SUBJECT_COLORS } from "./paper-palette";

type CourseRoute = { brandSlug: string; courseSlug: string };
type Course = NonNullable<Awaited<ReturnType<typeof getCourse>>>;

async function getSubjectChip({
  course,
  locale,
}: {
  course: Course;
  locale: string;
}): Promise<CatalogSubjectChip | null> {
  const subject = getSubject(course.categories);

  if (!isValidCategory(subject)) {
    return null;
  }

  const names = await getCategoryNames(locale);
  const label = names[subject];
  const repeatsTitle = label?.toLocaleLowerCase(locale) === course.title.toLocaleLowerCase(locale);

  return label && !repeatsTitle ? { label, ...SUBJECT_COLORS[subject] } : null;
}

async function getFacts({ course, locale }: { course: Course; locale: string }) {
  const [t, outline] = await Promise.all([
    getExtracted({ locale }),
    getPublicLibraryCourse({ courseId: course.id }),
  ]);

  const stats = outline?.stats;

  if (!stats || stats.chapterCount === 0) {
    return null;
  }

  const chapters = t("{count, plural, one {# chapter} other {# chapters}}", {
    count: stats.chapterCount,
  });

  if (stats.lessonCount === 0) {
    return chapters;
  }

  const lessons = t("{count, plural, one {# lesson} other {# lessons}}", {
    count: stats.lessonCount,
  });

  return `${chapters} · ${lessons}`;
}

/**
 * The course read's and the outline read's tags expire it when the course or its curriculum
 * changes; its chapter and lesson pages share the entry.
 */
async function getCourseCard(route: CourseRoute) {
  "use cache";
  cacheLife("catalog");

  const course = await getCourse(route);

  if (!course) {
    return null;
  }

  const locale = getSupportedLocaleFromLanguage(course.language);

  const [subject, facts] = await Promise.all([
    getSubjectChip({ course, locale }),
    getFacts({ course, locale }),
  ]);

  const image = await createCatalogOpenGraphImage({
    facts,
    fallbackImagePath: getDefaultChapterImage({ categories: course.categories }),
    imageUrl: course.imageUrl,
    language: course.language,
    subject,
    title: course.title,
  });

  return readShareCard(image);
}

/** A course that doesn't exist is sent to the site's card, drawn at build, so made-up slugs keep no image each. */
export async function createCourseOpenGraphImage({
  lang,
  ...route
}: CourseRoute & { lang: string }): Promise<Response> {
  const card = await getCourseCard({
    brandSlug: decodeRouteParam(route.brandSlug),
    courseSlug: decodeRouteParam(route.courseSlug),
  });

  if (!card) {
    const locale = isValidLocale(lang) ? lang : DEFAULT_LOCALE;

    return new Response(null, {
      headers: { Location: getPathname({ href: "/share-card", locale }) },
      status: 307,
    });
  }

  return answerShareCard(card);
}
