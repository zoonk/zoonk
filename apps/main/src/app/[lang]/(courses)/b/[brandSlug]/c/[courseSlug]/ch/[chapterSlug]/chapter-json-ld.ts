import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type getChapterUrls } from "@/lib/public/public-canonical";
import { getLessonHref } from "@/lib/public/public-hrefs";
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/public/structured-data";

/** The chapter's lessons in order, and where it sits in its course. */
export function chapterJsonLd({
  params,
  route: { chapter, course },
  urls,
}: {
  params: { brandSlug: string; courseSlug: string };
  route: LibraryChapterRoute;
  urls: Awaited<ReturnType<typeof getChapterUrls>>;
}) {
  return [
    itemListJsonLd({
      items: chapter.lessons.map((lesson) => ({
        name: lesson.title,
        url: getLocalizedUrl({
          href: getLessonHref({ ...params, chapterSlug: chapter.slug, lessonSlug: lesson.slug }),
          language: course.language,
        }),
      })),
      name: chapter.title,
      url: urls.canonical,
    }),
    breadcrumbJsonLd([
      { name: course.title, url: urls.course },
      { name: chapter.title, url: urls.current },
    ]),
  ];
}
