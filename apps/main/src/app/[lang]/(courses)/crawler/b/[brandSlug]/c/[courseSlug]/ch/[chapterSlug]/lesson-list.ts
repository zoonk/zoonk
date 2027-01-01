import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { html, htmlLink } from "@/lib/public/crawler-page";
import { getLessonHref } from "@/lib/public/public-hrefs";

/** A chapter's lessons, each with the line on what it teaches. */
export function lessonList({
  params,
  route: { chapter, course },
}: {
  params: { brandSlug: string; courseSlug: string };
  route: LibraryChapterRoute;
}) {
  return html`<ol>
    ${chapter.lessons.map(({ description, slug, title }) => {
      const href = getLessonHref({ ...params, chapterSlug: chapter.slug, lessonSlug: slug });
      const url = getLocalizedUrl({ href, language: course.language });

      return html`<li>
        ${htmlLink({ name: title, url })}
        <p>${description}</p>
      </li>`;
    })}
  </ol>`;
}
