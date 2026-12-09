import "server-only";
import { getDefaultChapterImage } from "@/lib/catalog/default-images";
import { getCategoryNames } from "@/lib/categories/category";
import { getLibraryOutlineStats } from "@/lib/public/library-outline";
import { getCourse } from "@zoonk/core/courses/get-course-by-slug";
import { getPublicLibraryCourse } from "@zoonk/core/library/courses/get-library-course";
import { decodeRouteParam } from "@zoonk/core/navigation/decode-route-param";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { isValidCategory } from "@zoonk/utils/categories";
import { DEFAULT_LOCALE, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type CatalogSubjectChip, createCatalogOpenGraphImage } from "./catalog-opengraph-image";
import { SUBJECT_COLORS } from "./paper-palette";

type CourseRoute = { brandSlug: string; courseSlug: string };
type Course = NonNullable<Awaited<ReturnType<typeof getCourse>>>;

/** The subject as the course page's label names it, in the course's language, unless the title already says it. */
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

/** The course outline's own count line, read as anyone sees the course. */
async function getFacts({ course, locale }: { course: Course; locale: string }) {
  const [t, outline] = await Promise.all([
    getExtracted({ locale }),
    getPublicLibraryCourse({ courseId: course.id }),
  ]);

  const stats = outline ? getLibraryOutlineStats(outline) : null;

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

  const course = await getCourse(route);
  const locale = getSupportedLocaleFromLanguage(course?.language ?? DEFAULT_LOCALE);

  const [subject, facts] = course
    ? await Promise.all([getSubjectChip({ course, locale }), getFacts({ course, locale })])
    : [null, null];

  const image = await createCatalogOpenGraphImage({
    facts,
    fallbackImagePath: getDefaultChapterImage({ categories: course?.categories ?? [] }),
    imageUrl: course?.imageUrl,
    language: course?.language ?? DEFAULT_LOCALE,
    subject,
    title: course?.title ?? "Zoonk",
  });

  const headers: [string, string][] = [];
  image.headers.forEach((value, key) => headers.push([key, value]));

  return { headers, png: new Uint8Array(await image.arrayBuffer()) };
}

export async function createCourseOpenGraphImage(route: CourseRoute): Promise<Response> {
  const { headers, png } = await getCourseCard({
    brandSlug: decodeRouteParam(route.brandSlug),
    courseSlug: decodeRouteParam(route.courseSlug),
  });

  return new Response(png, { headers });
}
