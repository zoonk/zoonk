import "server-only";
import { listPublicBrands } from "@zoonk/core/brands/directory/list-brands";
import { listCoursesPage } from "@zoonk/core/courses/list-courses";
import { getLibraryCourse } from "@zoonk/core/library/courses/get-library-course";
import UNLISTED_ROUTE from "./catalog-placeholder.json";

/** Every other page is written on its first request and kept, so the build stays short as the catalog grows. */
const PRERENDERED_COURSES = 12;

async function getPrerenderedCourses(lang: string) {
  const { courses } = await listCoursesPage({ language: lang, limit: PRERENDERED_COURSES });

  return courses.map((course) => ({
    brandSlug: course.organization.slug,
    courseId: course.id,
    courseSlug: course.slug,
  }));
}

async function getPrerenderedOutlines(lang: string) {
  const courses = await getPrerenderedCourses(lang);

  const outlines = await Promise.all(
    courses.map(async (course) => ({
      course,
      outline: await getLibraryCourse({ courseId: course.courseId }),
    })),
  );

  return outlines.map(({ course, outline }) => ({
    brandSlug: course.brandSlug,
    chapters: outline?.levels.flatMap((band) => band.chapters) ?? [],
    courseSlug: course.courseSlug,
  }));
}

function orUnlisted<T extends object>(params: T[], unlisted: T): T[] {
  return params.length > 0 ? params : [unlisted];
}

export async function getCourseStaticParams(lang: string) {
  const courses = await getPrerenderedCourses(lang);

  return orUnlisted(
    courses.map(({ brandSlug, courseSlug }) => ({ brandSlug, courseSlug })),
    { brandSlug: UNLISTED_ROUTE.brandSlug, courseSlug: UNLISTED_ROUTE.courseSlug },
  );
}

export async function getBrandStaticParams(lang: string) {
  const brands = await listPublicBrands({ language: lang });

  return orUnlisted(
    brands.slice(0, PRERENDERED_COURSES).map(({ slug }) => ({ brandSlug: slug })),
    { brandSlug: UNLISTED_ROUTE.brandSlug },
  );
}

/** One tab of a company's page: only the page itself is built ahead, and each tab on its first request. */
export function getBrandTabStaticParams() {
  return [{ brandSlug: UNLISTED_ROUTE.brandSlug }];
}

export function getTopicStaticParams() {
  return [{ brandSlug: UNLISTED_ROUTE.brandSlug, topic: UNLISTED_ROUTE.topic }];
}

export function getProductStaticParams() {
  return [{ brandSlug: UNLISTED_ROUTE.brandSlug, productSlug: UNLISTED_ROUTE.productSlug }];
}

/** Jobs come and go daily, so each page is written on its first request. */
export function getOpeningStaticParams() {
  return [{ brandSlug: UNLISTED_ROUTE.brandSlug, openingSlug: UNLISTED_ROUTE.openingSlug }];
}

/** People come and go, so each page is written on its first visit. */
export function getPersonStaticParams() {
  return [{ username: UNLISTED_ROUTE.username }];
}

export function getPersonProjectStaticParams() {
  return [{ projectId: UNLISTED_ROUTE.projectId, username: UNLISTED_ROUTE.username }];
}

export function getPersonSkillStaticParams() {
  return [{ skillId: UNLISTED_ROUTE.skillId, username: UNLISTED_ROUTE.username }];
}

/** No card is drawn at build: one placeholder makes Next keep each course's card from its first request. */
export function getCourseShareCardStaticParams() {
  return [{ brandSlug: UNLISTED_ROUTE.brandSlug, courseSlug: UNLISTED_ROUTE.courseSlug }];
}

export function getCompanyLessonStaticParams() {
  return [
    {
      brandSlug: UNLISTED_ROUTE.brandSlug,
      courseSlug: UNLISTED_ROUTE.courseSlug,
      lessonSlug: UNLISTED_ROUTE.lessonSlug,
    },
  ];
}

export async function getChapterStaticParams(lang: string) {
  const outlines = await getPrerenderedOutlines(lang);

  return orUnlisted(
    outlines.flatMap(({ brandSlug, chapters, courseSlug }) => {
      const [chapter] = chapters;
      return chapter ? [{ brandSlug, chapterSlug: chapter.slug, courseSlug }] : [];
    }),
    {
      brandSlug: UNLISTED_ROUTE.brandSlug,
      chapterSlug: UNLISTED_ROUTE.chapterSlug,
      courseSlug: UNLISTED_ROUTE.courseSlug,
    },
  );
}

export async function getLessonStaticParams(lang: string) {
  const outlines = await getPrerenderedOutlines(lang);

  return orUnlisted(
    outlines.flatMap(({ brandSlug, chapters, courseSlug }) => {
      const chapter = chapters.find((item) => item.lessons.length > 0);
      const [lesson] = chapter?.lessons ?? [];

      return chapter && lesson
        ? [{ brandSlug, chapterSlug: chapter.slug, courseSlug, lessonSlug: lesson.slug }]
        : [];
    }),
    UNLISTED_ROUTE,
  );
}
