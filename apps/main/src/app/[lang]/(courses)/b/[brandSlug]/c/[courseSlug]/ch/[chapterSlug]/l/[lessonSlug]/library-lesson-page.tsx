import { CatalogHero } from "@/components/catalog-site/catalog-hero";
import { CourseArt } from "@/components/catalog-site/course-art";
import { CourseArtPiece } from "@/components/catalog-site/course-art-piece";
import { CourseClosing } from "@/components/catalog-site/course-bar";
import { getCourseTone } from "@/components/catalog-site/course-tone";
import { getInstrumentArt } from "@/components/catalog-site/instrument-art";
import { LessonQuestion, LessonWords } from "@/components/catalog-site/lesson-opening";
import { LessonRail } from "@/components/catalog-site/lesson-rail";
import { placeLessons, readShownLessons } from "@/components/catalog-site/library-lessons";
import { CourseProgressScope } from "@/components/catalog/course-progress";
import { Cast } from "@/components/marketing/poster-art";
import { NoSessionNote } from "@/components/public/no-account-note";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { type LibraryLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { getLessonUrls } from "@/lib/public/public-canonical";
import { getChapterHref, getLessonHref, getOpenHref } from "@/lib/public/public-hrefs";
import { getLevelLabels, getTotalDurationLabel } from "@/lib/public/public-labels";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLessonPlayerPath } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
/* oxlint-disable no-magic-numbers -- Where a poster's pieces lie, in the design's pixels. */
import { LessonJsonLd } from "./lesson-json-ld";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";

type Params = { brandSlug: string; courseSlug: string };

/** What the lesson teaches, in its own sentences: open, since search reads it too. */
async function LessonIdeas({ ideas }: { ideas: string[] }) {
  const t = await getExtracted();

  if (ideas.length === 0) {
    return null;
  }

  return (
    <Field aria-labelledby="lesson-ideas" tone="paper">
      <div className="st-wrap st-whole st-ideas">
        <Headline id="lesson-ideas" size="small">
          {t("What you’ll learn")}
        </Headline>
        <ul className="st-points">
          {ideas.map((idea) => (
            <li key={idea}>
              <LessonRichText text={idea} />
            </li>
          ))}
        </ul>
      </div>
    </Field>
  );
}

/** The chapter's other lessons: the ones after this, or at its end the ones before. */
async function ChapterRail({ params, route }: { params: Params; route: LibraryLessonRoute }) {
  const [t, tMarketing] = await Promise.all([getExtracted(), getExtracted("marketing")]);
  const placed = placeLessons(route.chapter);
  const at = placed.findIndex(({ lesson }) => lesson.id === route.lesson.id);
  const after = placed.slice(at + 1);

  const lessons = await readShownLessons({
    params,
    placements: after.length > 0 ? after : placed.slice(0, at),
  });

  return (
    <LessonRail
      label={t("Lessons in {chapter}", { chapter: route.chapter.title })}
      lessons={lessons}
      title={
        after.length > 0
          ? tMarketing.rich({
              description:
                "On a lesson's page, over the chapter's next lessons. <em> marks the part on its own line.",
              message: "Next in <em>this chapter.</em>",
              values: { em },
            })
          : tMarketing.rich({
              description:
                "On the page of a chapter's last lesson, over the chapter's other lessons. <em> marks the part on its own line.",
              message: "Also in <em>this chapter.</em>",
              values: { em },
            })
      }
    >
      <Link className="st-more" href={getCourseHref(params)}>
        {tMarketing("See the whole course")}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </LessonRail>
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
  const subject = getSubject(course.categories);
  const startChapterId = number > 1 ? chapter.id : null;

  const [t, levelLabels, urls, duration] = await Promise.all([
    getExtracted(),
    getLevelLabels({ audience: course.audience }),
    getLessonUrls({
      ...params,
      chapterSlug: chapter.slug,
      language: course.language,
      lessonId: lesson.id,
      lessonSlug: lesson.slug,
    }),
    getTotalDurationLabel(route.lesson.estimatedMinutes),
  ]);

  const { firstScreen: screen } = lesson;

  const opening = {
    lessonId: lesson.id,
    origin: getLessonHref({ ...params, chapterSlug: chapter.slug, lessonSlug: lesson.slug }),
    playerPath,
  };

  return (
    <PublicPage
      closing={
        <CourseClosing
          chapterId={startChapterId}
          course={course}
          mood="cheer"
          floating
          question={t.rich({
            description:
              "A lesson page's last line, over the button that starts its course. {course} is the course's name. <em> marks it, on its own line.",
            message: "Keep going with <em>{course}</em>",
            values: { course: course.title, em },
          })}
          tone={getCourseTone({ subject, title: course.title })}
        />
      }
      ownStart
      pathname={getOpenHref({ href: opening.origin, isWritten: lesson.isWritten })}
      tone="sky"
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
          {
            href: getOpenHref({
              href: getChapterHref({ ...params, chapterSlug: chapter.slug }),
              isWritten: chapter.isWritten,
            }),
            label: chapter.title,
          },
        ]}
        // A question's own card says the rest, so its page only adds how long the lesson is.
        detail={screen?.kind === "choice" && duration}
        id={`lesson-title-${lesson.id}`}
        lead={screen?.kind === "choice" ? lesson.description : null}
        name={lesson.title}
        scene={
          screen?.kind === "choice" ? (
            <div className="st-asking">
              <CourseArt
                course={course}
                eager
                instrumentArt={getInstrumentArt(course)}
                sizes="280px"
                subject={subject}
              />
              <CourseProgressScope courseId={course.id} lessonId={lesson.id}>
                <LessonQuestion {...opening} screen={screen} />
              </CourseProgressScope>
            </div>
          ) : (
            <Scene height={780} phone={400}>
              <CourseArtPiece
                at={[90, 60, 500, 6]}
                course={course}
                phone={[90, 0, 280, 6]}
                subject={subject}
              />
              <Cast at={[-10, 470, 250, -6]} layer={3} name="zu-wow" phone={[10, 210, 145, -6]} />
            </Scene>
          )
        }
        tone="sky"
      >
        {screen?.kind !== "choice" && (
          <>
            <LessonWords {...opening} description={lesson.description} screen={screen} />
            <p className="st-note st-cstart-note">
              <NoSessionNote>
                {t(
                  "{minutes, plural, one {# minute. No account needed.} other {# minutes. No account needed.}}",
                  { minutes: route.lesson.estimatedMinutes },
                )}
              </NoSessionNote>
            </p>
          </>
        )}
      </CatalogHero>

      <LessonIdeas ideas={ideas} />
      <ChapterRail params={params} route={route} />
    </PublicPage>
  );
}
