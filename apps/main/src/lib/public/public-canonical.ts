import "server-only";
import {
  type LibraryChapterRoute,
  type LibraryLessonRoute,
} from "@/data/catalog/resolve-catalog-route";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getChapterHomeRoute, getLessonHomeRoute } from "@zoonk/core/library/routes/get-home-route";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { getChapterHref, getLessonHref } from "./public-hrefs";

type Params = { brandSlug: string; courseSlug: string };

export function getCourseUrl({
  brandSlug,
  courseSlug,
  language,
}: Params & { language: string }): string {
  return getLocalizedUrl({ href: getCourseHref({ brandSlug, courseSlug }), language });
}

/** In its home course, at the company's address of today: one it had before still opens the page. */
function isChapterAtHome({
  params,
  route: { chapter, course },
}: {
  params: Params;
  route: LibraryChapterRoute;
}): boolean {
  return chapter.homeCourseId === course.id && course.organization?.slug === params.brandSlug;
}

/**
 * A shared chapter's canonical URL is its home placement, so search engines see one page per chapter.
 * Most are read at home, where the address is already the one to name.
 */
export async function getChapterUrls({
  params,
  route,
}: {
  params: Params;
  route: LibraryChapterRoute;
}) {
  const { chapter, course } = route;
  const { language } = course;

  const home = isChapterAtHome({ params, route })
    ? null
    : await getChapterHomeRoute({ chapterId: chapter.id });

  const current = getLocalizedUrl({
    href: getChapterHref({ ...params, chapterSlug: chapter.slug }),
    language,
  });

  return {
    canonical: home
      ? getLocalizedUrl({ href: getChapterHref(home), language: home.language })
      : current,
    course: getCourseUrl({ ...params, language }),
    current,
  };
}

export async function getLessonUrls({
  params,
  route,
}: {
  params: Params;
  route: LibraryLessonRoute;
}) {
  const { chapter, course, lesson } = route;
  const { language } = course;
  const place = { ...params, chapterSlug: chapter.slug };
  const isHome = lesson.homeChapterId === chapter.id && isChapterAtHome({ params, route });
  const home = isHome ? null : await getLessonHomeRoute({ lessonId: lesson.id });

  const current = getLocalizedUrl({
    href: getLessonHref({ ...place, lessonSlug: lesson.slug }),
    language,
  });

  return {
    canonical: home
      ? getLocalizedUrl({ href: getLessonHref(home), language: home.language })
      : current,
    chapter: getLocalizedUrl({ href: getChapterHref(place), language }),
    course: getCourseUrl({ ...params, language }),
    current,
  };
}
