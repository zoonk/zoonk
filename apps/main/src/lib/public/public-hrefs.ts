type ChapterHrefParams = { brandSlug: string; chapterSlug: string; courseSlug: string };

export function getChapterHref({ brandSlug, chapterSlug, courseSlug }: ChapterHrefParams) {
  return `/b/${brandSlug}/c/${courseSlug}/ch/${chapterSlug}` as const;
}

export function getLessonHref(params: ChapterHrefParams & { lessonSlug: string }) {
  return `${getChapterHref(params)}/l/${params.lessonSlug}` as const;
}

/**
 * Most of the Library is lessons nobody has asked for yet: a name and a line. Such a lesson opens
 * under `/start`, which robots.txt keeps crawlers out of and Next never stores, and its chapter is
 * what people find in search. Its public address sends there until it's written.
 */
export function getOpenHref({
  href,
  isWritten,
}: {
  href: ReturnType<typeof getLessonHref>;
  isWritten: boolean;
}) {
  return isWritten ? href : (`/start${href}` as const);
}
