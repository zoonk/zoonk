/* oxlint-disable no-magic-numbers -- Where a poster's pieces lie, in the design's pixels. */
import { CatalogHero } from "@/components/catalog-site/catalog-hero";
import { CourseClosing, CourseStart } from "@/components/catalog-site/course-bar";
import { CoursePlace } from "@/components/catalog-site/course-place";
import { CourseScene } from "@/components/catalog-site/course-scene";
import { getCourseTone } from "@/components/catalog-site/course-tone";
import { LessonRail } from "@/components/catalog-site/lesson-rail";
import {
  pickSample,
  placeLessons,
  readShownLessons,
} from "@/components/catalog-site/library-lessons";
import { PointsSection } from "@/components/catalog-site/points-section";
import { Cast } from "@/components/marketing/poster-art";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { StartFreeNote } from "@/components/public/start-free-note";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getChapterUrls } from "@/lib/public/public-canonical";
import { getChapterHref, getLessonHref, getOpenHref } from "@/lib/public/public-hrefs";
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/public/structured-data";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";

type Params = { brandSlug: string; courseSlug: string };

/** What the chapter teaches, in the minutes its lessons take. */
async function ChapterObjectives({ chapter }: { chapter: LibraryChapterRoute["chapter"] }) {
  const [t, tMarketing] = await Promise.all([getExtracted(), getExtracted("marketing")]);
  const minutes = chapter.lessons.reduce((sum, lesson) => sum + lesson.estimatedMinutes, 0);

  if (chapter.objectives.length === 0) {
    return null;
  }

  return (
    <PointsSection
      id="objectives-title"
      points={chapter.objectives}
      scene={
        <Scene height={600} phone={330}>
          <Cast at={[150, 90, 400, 4]} name="zu-proud" phone={[95, 20, 210, 4]} />
        </Scene>
      }
      title={
        minutes > 0
          ? tMarketing("{minutes, plural, one {After this minute} other {After these # minutes}}", {
              minutes,
            })
          : t("What you’ll learn")
      }
      tone="mint"
    />
  );
}

export async function LibraryChapterPage({
  params,
  route,
}: {
  params: Params;
  route: LibraryChapterRoute;
}) {
  const { chapter, course, number } = route;
  const hasLesson = chapter.lessons.length > 0;
  const subject = getSubject(course.categories);
  const tone = getCourseTone({ subject, title: course.title });
  const startChapterId = hasLesson && number > 1 ? chapter.id : null;

  const [t, tMarketing, urls, lessons] = await Promise.all([
    getExtracted(),
    getExtracted("marketing"),
    getChapterUrls({
      ...params,
      chapterId: chapter.id,
      chapterSlug: chapter.slug,
      language: course.language,
    }),
    readShownLessons({ params, placements: placeLessons(chapter) }),
  ]);

  const { rail, sample } = pickSample(lessons);

  return (
    <PublicPage
      closing={
        <CourseClosing
          chapterId={startChapterId}
          course={course}
          mood="cheer"
          question={tMarketing.rich({
            description:
              "A course page's last line, over the button that starts the course. <em> marks the part on its own line.",
            message: "Start at <em>your level.</em>",
            values: { em },
          })}
          tone={tone}
        />
      }
      ownStart
      pathname={getOpenHref({
        href: getChapterHref({ ...params, chapterSlug: chapter.slug }),
        isWritten: chapter.isWritten,
      })}
      tone={tone}
    >
      <PublicViewTracker contentId={chapter.id} page="chapter" />

      <JsonLd
        items={[
          itemListJsonLd({
            items: chapter.lessons
              .filter((lesson) => lesson.isWritten)
              .map((lesson) => ({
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
          { label: t("Chapter {number}", { number: String(number) }) },
        ]}
        id={`chapter-title-${chapter.id}`}
        lead={chapter.description}
        name={chapter.title}
        scene={<CourseScene cast="zu-happy" course={course} lesson={sample} subject={subject} />}
        tone={tone}
      >
        <CourseStart chapterId={startChapterId} courseId={course.id} />
        <p className="st-note st-cstart-note">
          {hasLesson ? <StartFreeNote /> : t("This chapter’s lessons are prepared when you start.")}
        </p>
      </CatalogHero>

      <LessonRail
        label={t("Lessons")}
        lessons={rail}
        title={tMarketing.rich({
          description:
            "On a chapter's page, over its lessons. <em> marks the part on its own line.",
          message: "Lessons in <em>this chapter.</em>",
          values: { em },
        })}
      />
      <ChapterObjectives chapter={chapter} />
      <CoursePlace params={params} route={route} tone={tone} />
    </PublicPage>
  );
}
