import { toLessonJsonLd } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/lesson-json-ld";
import { getLibraryLessonMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/library-lesson-metadata";
import { placeOtherLessons, readShownLessons } from "@/components/catalog-site/library-lessons";
import { resolveLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { crawlerPage, html, htmlLink, missingCrawlerPage } from "@/lib/public/crawler-page";
import { toWords } from "@/lib/public/plain-words";
import { getLessonUrls } from "@/lib/public/public-canonical";
import { getLevelLabels } from "@/lib/public/public-labels";
import { getPublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { drawText, lessonList, screenWords } from "../../lesson-words";

type Context =
  RouteContext<"/[lang]/crawler/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]">;

/** A lesson for a crawler or an assistant, at the lesson's own address (`page-routes.ts`). */
export async function GET(_request: Request, { params }: Context) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveLessonRoute(routeParams);

  if (route.kind !== "library") {
    return missingCrawlerPage({ locale, route });
  }

  const [lesson, others] = await Promise.all([
    getPublicLibraryLesson({ lessonId: route.lesson.id }),
    readShownLessons({ params: routeParams, ...placeOtherLessons(route) }),
  ]);

  if (!lesson) {
    return missingCrawlerPage({ locale, route: { kind: "notFound" } });
  }

  const { chapter, course } = route;
  const { description, firstScreen: screen, summary, title } = lesson;
  const ideas = summary?.ideas.map((idea) => idea.text) ?? [];

  const [t, head, levelLabels, urls] = await Promise.all([
    getExtracted({ locale }),
    getLibraryLessonMetadata({ lesson, locale: lang, params: routeParams, route }),
    getLevelLabels({ audience: course.audience, locale }),
    getLessonUrls({ params: routeParams, route }),
  ]);

  return crawlerPage({
    body: html`<nav>
        ${htmlLink({ name: course.title, url: urls.course })} /
        ${htmlLink({ name: chapter.title, url: urls.chapter })}
      </nav>
      <main>
        <h1>${title}</h1>
        ${screen?.kind === "text" ? "" : html`<p>${description}</p>`}${
          screen?.kind === "choice" ? drawText(screen.context ?? "") : ""
        }${screenWords(screen)}${
          ideas.length > 0
            ? html`<h2>${t("What you’ll learn")}</h2>
                <ul>
                  ${ideas.map((idea) => html`<li>${toWords(idea)}</li>`)}
                </ul>`
            : ""
        }
        <h2>${t("Lessons in {chapter}", { chapter: chapter.title })}</h2>
        ${lessonList({ language: course.language, lessons: others })}
      </main>`,
    head,
    jsonLd: toLessonJsonLd({ ideas, lesson, levelLabels, route, urls }),
    language: lang,
  });
}
