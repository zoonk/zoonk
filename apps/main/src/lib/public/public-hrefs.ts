type ChapterHrefParams = { brandSlug: string; chapterSlug: string; courseSlug: string };

export function getChapterHref({ brandSlug, chapterSlug, courseSlug }: ChapterHrefParams) {
  return `/b/${brandSlug}/c/${courseSlug}/ch/${chapterSlug}` as const;
}

export function getLessonHref(params: ChapterHrefParams & { lessonSlug: string }) {
  return `${getChapterHref(params)}/l/${params.lessonSlug}` as const;
}

/** The words a free tool's page opens with in its box, carried from an example on another page. */
export const TOOL_WORDS_PARAM = "words";
