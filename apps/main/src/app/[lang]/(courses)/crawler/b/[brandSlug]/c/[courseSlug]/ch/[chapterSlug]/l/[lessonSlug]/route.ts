import { toLessonJsonLd } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/lesson-json-ld";
import { getLibraryLessonMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/library-lesson-metadata";
import { resolveLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { crawlerPage, html, htmlLink, missingCrawlerPage } from "@/lib/public/crawler-page";
import { getLessonUrls } from "@/lib/public/public-canonical";
import { getLevelLabels } from "@/lib/public/public-labels";
import {
  type PublicLibraryLesson,
  getPublicLibraryLesson,
} from "@zoonk/core/library/lessons/get-public-library-lesson";
import { parseRichInline } from "@zoonk/learn/rich-text/rich-text-parser";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { lessonList } from "../../lesson-list";

type Context =
  RouteContext<"/[lang]/crawler/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]">;

/** A lesson's marks go, except around its formulas: these readers know LaTeX. */
function toWords(text: string): string {
  return parseRichInline(text)
    .map((segment) =>
      segment.kind === "math" || segment.kind === "displayMath"
        ? `$${segment.text}$`
        : segment.text,
    )
    .join("");
}

function paragraphs(text: string) {
  return text.split("\n").flatMap((line) => (line.trim() ? html`<p>${toWords(line)}</p>` : []));
}

/** What a person reads first: the lesson's opening words or question, or else its line. */
function opening({ description, firstScreen }: PublicLibraryLesson) {
  if (firstScreen?.kind === "text") {
    return paragraphs(firstScreen.text);
  }

  if (firstScreen?.kind !== "choice") {
    return html`<p>${description}</p>`;
  }

  const { context, options, question } = firstScreen;
  const answers = options.map((option) => html`<li>${toWords(option.text)}</li>`);

  return html`<p>${description}</p>
    ${paragraphs(context ?? "")}${paragraphs(question)}
    <ul>
      ${answers}
    </ul>`;
}

/** A lesson for a crawler or an assistant, at the lesson's own address (`page-routes.ts`). */
export async function GET(_request: Request, { params }: Context) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveLessonRoute(routeParams);

  if (route.kind !== "library") {
    return missingCrawlerPage({ locale, route });
  }

  // Most lessons are still a name and a line, which their chapter's read has.
  const written = route.lesson.isWritten
    ? await getPublicLibraryLesson({ lessonId: route.lesson.id })
    : null;

  const { chapter, course } = route;
  const lesson = written ?? route.lesson;
  const ideas = written?.summary?.ideas.map((idea) => idea.text) ?? [];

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
        <h1>${lesson.title}</h1>
        ${written ? opening(written) : html`<p>${lesson.description}</p>`}${
          ideas.length > 0
            ? html`<h2>${t("What you’ll learn")}</h2>
                <ul>
                  ${ideas.map((idea) => html`<li>${toWords(idea)}</li>`)}
                </ul>`
            : ""
        }
        <h2>${t("Lessons in {chapter}", { chapter: chapter.title })}</h2>
        ${lessonList({ params: routeParams, route })}
      </main>`,
    head,
    jsonLd: toLessonJsonLd({ ideas, lesson, levelLabels, route, toWords, urls }),
    language: lang,
  });
}
