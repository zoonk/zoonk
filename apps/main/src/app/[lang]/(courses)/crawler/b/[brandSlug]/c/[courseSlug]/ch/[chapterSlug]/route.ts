import { chapterJsonLd } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/chapter-json-ld";
import { getLibraryChapterMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/library-chapter-metadata";
import {
  placeChapters,
  placeLessons,
  readShownLessons,
} from "@/components/catalog-site/library-lessons";
import { resolveChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { crawlerPage, html, htmlLink, missingCrawlerPage } from "@/lib/public/crawler-page";
import { getChapterUrls } from "@/lib/public/public-canonical";
import { getChapterHref } from "@/lib/public/public-hrefs";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { lessonList } from "./lesson-words";

type Context = RouteContext<"/[lang]/crawler/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]">;

/** A chapter for a crawler or an assistant, at the chapter's own address (`page-routes.ts`). */
export async function GET(_request: Request, { params }: Context) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveChapterRoute(routeParams);

  if (route.kind !== "library") {
    return missingCrawlerPage({ locale, route });
  }

  const { chapter, course } = route;
  const { language } = course;

  const [t, head, lessons, urls] = await Promise.all([
    getExtracted({ locale }),
    getLibraryChapterMetadata({ locale: lang, params: routeParams, route }),
    readShownLessons({ params: routeParams, placements: placeLessons(chapter) }),
    getChapterUrls({ params: routeParams, route }),
  ]);

  const places = placeChapters(route).map(({ id, number, slug, title }) => {
    const href = getChapterHref({ ...routeParams, chapterSlug: slug });
    const url = getLocalizedUrl({ href, language });
    const name = id === chapter.id ? title : htmlLink({ name: title, url });
    return html`<li value="${String(number)}">${name}</li>`;
  });

  return crawlerPage({
    body: html`<nav>${htmlLink({ name: course.title, url: urls.course })}</nav>
      <main>
        <h1>${chapter.title}</h1>
        <p>${chapter.description}</p>
        <h2>${t("Lessons")}</h2>
        ${lessonList({ language, lessons })}${
          chapter.objectives.length > 0
            ? html`<h2>${t("What you’ll learn")}</h2>
                <ul>
                  ${chapter.objectives.map((objective) => html`<li>${objective}</li>`)}
                </ul>`
            : ""
        }
        <h2>${course.title}</h2>
        <ol>
          ${places}
        </ol>
      </main>`,
    head,
    jsonLd: chapterJsonLd({ params: routeParams, route, urls }),
    language: lang,
  });
}
