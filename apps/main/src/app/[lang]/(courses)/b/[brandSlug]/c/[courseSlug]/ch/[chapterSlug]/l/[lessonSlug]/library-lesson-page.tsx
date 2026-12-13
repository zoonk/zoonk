import { CatalogHero } from "@/components/catalog-site/catalog-hero";
import { CatalogTree } from "@/components/catalog-site/catalog-tree";
import { getChapterLessonNodes } from "@/components/catalog-site/chapter-lesson-nodes";
import { CourseClosing } from "@/components/catalog-site/course-bar";
import { CourseWhole } from "@/components/catalog-site/course-whole";
import { LessonOpening } from "@/components/catalog-site/lesson-opening";
import { CourseProgressScope } from "@/components/catalog/course-progress";
import { NoSessionNote } from "@/components/public/no-account-note";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { type LibraryLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseHref } from "@/data/courses/course-href";
import { getLessonUrls } from "@/lib/public/public-canonical";
import { getChapterHref, getLessonHref, getLessonPlayerPath } from "@/lib/public/public-hrefs";
import { getLevelLabels } from "@/lib/public/public-labels";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { LessonJsonLd } from "./lesson-json-ld";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";

type Params = { brandSlug: string; courseSlug: string };

/** What the lesson teaches, in its own sentences, numbered: open, since search reads it too. */
async function LessonIdeas({ ideas }: { ideas: string[] }) {
  const t = await getExtracted();

  if (ideas.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="lesson-ideas" className="st-sec st-ideas st-wrap st-grid">
      <h2 className="st-h2 st-trim" id="lesson-ideas">
        {t("What you'll learn")}
      </h2>

      <ol className="st-ideas-list">
        {ideas.map((idea, index) => (
          <li key={idea}>
            <i>{index + 1}</i>
            <p>
              <LessonRichText text={idea} />
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Only this public part is in the HTML; every other screen loads in the player after the first answer. */
export async function LibraryLessonPage({
  lesson,
  locale,
  params,
  route,
}: {
  lesson: PublicLibraryLesson;
  locale: SupportedLocale;
  params: Params;
  route: LibraryLessonRoute;
}) {
  const { chapter, course, number } = route;
  const playerPath = getLessonPlayerPath({ lessonId: lesson.id, locale });
  const ideas = lesson.summary?.ideas.map((idea) => idea.text) ?? [];
  const startChapterId = number > 1 ? chapter.id : null;

  const [t, levelLabels, urls, nodes] = await Promise.all([
    getExtracted(),
    getLevelLabels({ audience: course.audience }),
    getLessonUrls({
      ...params,
      chapterSlug: chapter.slug,
      language: course.language,
      lessonId: lesson.id,
      lessonSlug: lesson.slug,
    }),
    getChapterLessonNodes({ currentLessonId: lesson.id, params, route }),
  ]);

  // A lesson that opens without words or a question holds its description in the box instead.
  const opensWithWords =
    lesson.firstScreen?.kind === "text" || lesson.firstScreen?.kind === "choice";

  const active = nodes.findIndex((node) => node.id === lesson.id);

  return (
    <PublicPage
      closing={
        <CourseClosing
          chapterId={startChapterId}
          course={course}
          mood="cheer"
          question={t("Keep going with {course}", { course: course.title })}
        />
      }
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <PublicViewTracker contentId={lesson.id} page="lesson" />

      <LessonJsonLd
        breadcrumbs={[
          { name: course.title, url: urls.course },
          { name: chapter.title, url: urls.chapter },
          { name: lesson.title, url: urls.current },
        ]}
        lesson={{
          course: { name: course.title, url: urls.course },
          description: lesson.description,
          language: course.language,
          level: levelLabels[chapter.level],
          name: lesson.title,
          teaches: ideas,
          url: urls.canonical,
        }}
      />

      <CatalogHero
        crumbs={[
          { href: getCourseHref(params), label: course.title },
          { href: getChapterHref({ ...params, chapterSlug: chapter.slug }), label: chapter.title },
        ]}
        id={`lesson-title-${lesson.id}`}
        lead={opensWithWords ? lesson.description : null}
        name
        title={lesson.title}
      >
        <div className="st-ask" data-kind={lesson.firstScreen?.kind ?? "none"}>
          <CourseProgressScope courseId={course.id} lessonId={lesson.id}>
            <LessonOpening
              description={lesson.description}
              lessonId={lesson.id}
              origin={getLessonHref({
                ...params,
                chapterSlug: chapter.slug,
                lessonSlug: lesson.slug,
              })}
              playerPath={playerPath}
              screen={lesson.firstScreen}
            />
          </CourseProgressScope>
        </div>

        <CatalogTree
          active={active === -1 ? null : active}
          label={t("Lessons in {chapter}", { chapter: chapter.title })}
          nodes={nodes}
          note={
            <NoSessionNote>
              {t(
                "{minutes, plural, one {# minute. No account needed.} other {# minutes. No account needed.}}",
                { minutes: route.lesson.estimatedMinutes },
              )}
            </NoSessionNote>
          }
        />
      </CatalogHero>

      <LessonIdeas ideas={ideas} />
      <CourseWhole params={params} route={route} />
    </PublicPage>
  );
}
