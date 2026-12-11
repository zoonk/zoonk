import { CatalogHero } from "@/components/catalog-site/catalog-hero";
import { CatalogTree } from "@/components/catalog-site/catalog-tree";
import { getChapterLessonNodes } from "@/components/catalog-site/chapter-lesson-nodes";
import { CourseBar, CourseClosing, ForVisitors } from "@/components/catalog-site/course-bar";
import { CoursePlace } from "@/components/catalog-site/course-place";
import { LessonOpening } from "@/components/catalog-site/lesson-opening";
import { CourseProgressScope } from "@/components/catalog/course-progress";
import { JsonLd } from "@/components/public/json-ld";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseHref } from "@/data/courses/course-href";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getChapterUrls } from "@/lib/public/public-canonical";
import { getLessonHref, getLessonPlayerPath } from "@/lib/public/public-hrefs";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/public/structured-data";
import { getPublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { CheckIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

type Params = { brandSlug: string; courseSlug: string };

/** What the chapter teaches, beside its first lesson as that lesson opens. */
async function ChapterAfter({
  locale,
  params,
  route,
}: {
  locale: SupportedLocale;
  params: Params;
  route: LibraryChapterRoute;
}) {
  const { chapter, course } = route;
  const first = chapter.lessons[0];
  const minutes = chapter.lessons.reduce((sum, lesson) => sum + lesson.estimatedMinutes, 0);

  const [t, tMarketing, lesson, firstMinutes] = await Promise.all([
    getExtracted(),
    getExtracted("marketing"),
    first ? getPublicLibraryLesson({ lessonId: first.id }) : null,
    getTotalDurationLabel(first?.estimatedMinutes ?? 0),
  ]);

  if (chapter.objectives.length === 0 && !lesson) {
    return null;
  }

  return (
    <section aria-labelledby="chapter-after" className="st-sec st-after st-wrap st-grid">
      <div className="st-after-text">
        <h2 className="st-h2 st-trim" id="chapter-after">
          {minutes > 0
            ? tMarketing(
                "{minutes, plural, one {After this minute} other {After these # minutes}}",
                { minutes },
              )
            : t("What you'll learn")}
        </h2>

        {chapter.objectives.length > 0 && (
          <ul className="st-fit-list">
            {chapter.objectives.map((objective) => (
              <li key={objective}>
                <CheckIcon aria-hidden="true" className="st-fit-check" />
                {objective}
              </li>
            ))}
          </ul>
        )}
      </div>

      {lesson && first && (
        <CourseProgressScope courseId={course.id} lessonId={lesson.id}>
          <article aria-labelledby="chapter-first-lesson" className="st-plate st-opening">
            <header className="st-opening-head">
              <h3 id="chapter-first-lesson">{lesson.title}</h3>
              <span className="st-opening-time">{firstMinutes}</span>
            </header>

            <LessonOpening
              description={lesson.description}
              lessonId={lesson.id}
              origin={getLessonHref({
                ...params,
                chapterSlug: chapter.slug,
                lessonSlug: first.slug,
              })}
              playerPath={getLessonPlayerPath({ lessonId: lesson.id, locale })}
              screen={lesson.firstScreen}
            />
          </article>
        </CourseProgressScope>
      )}
    </section>
  );
}

export async function LibraryChapterPage({
  locale,
  params,
  route,
}: {
  locale: SupportedLocale;
  params: Params;
  route: LibraryChapterRoute;
}) {
  const { chapter, course, number, total } = route;
  const hasLesson = chapter.lessons.length > 0;
  const startChapterId = hasLesson && number > 1 ? chapter.id : null;

  const [t, tMarketing, urls, nodes] = await Promise.all([
    getExtracted(),
    getExtracted("marketing"),
    getChapterUrls({
      ...params,
      chapterId: chapter.id,
      chapterSlug: chapter.slug,
      language: course.language,
    }),
    getChapterLessonNodes({ currentLessonId: null, params, route }),
  ]);

  return (
    <PublicPage
      closing={
        <CourseClosing
          chapterId={startChapterId}
          course={course}
          mood="cheer"
          question={tMarketing("Start at your level.")}
        />
      }
      ownStart
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <PublicViewTracker contentId={chapter.id} page="chapter" />

      <JsonLd
        items={[
          itemListJsonLd({
            items: chapter.lessons.map((lesson) => ({
              name: lesson.title,
              url: getLocalizedUrl({
                href: getLessonHref({
                  ...params,
                  chapterSlug: chapter.slug,
                  lessonSlug: lesson.slug,
                }),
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
        ]}
      />

      <CatalogHero
        crumbs={[
          { href: getCourseHref(params), label: course.title },
          {
            label: t("Chapter {number} of {total}", {
              number: String(number),
              total: String(total),
            }),
          },
        ]}
        id={`chapter-title-${chapter.id}`}
        lead={chapter.description}
        name
        title={chapter.title}
      >
        <CourseBar chapterId={startChapterId} course={course} />

        {nodes.length > 0 ? (
          <CatalogTree
            active={0}
            label={t("Lessons")}
            nodes={nodes}
            note={
              <ForVisitors courseId={course.id}>{t("Start free, no account needed.")}</ForVisitors>
            }
          />
        ) : (
          <p className="st-note st-chero-note">
            <ForVisitors courseId={course.id}>
              {hasLesson
                ? t("Start free, no account needed.")
                : t("This chapter's lessons are prepared when you start.")}
            </ForVisitors>
          </p>
        )}
      </CatalogHero>

      <ChapterAfter locale={locale} params={params} route={route} />
      <CoursePlace params={params} route={route} />
    </PublicPage>
  );
}
