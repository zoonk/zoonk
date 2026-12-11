import { CatalogHero, type Crumb } from "@/components/catalog-site/catalog-hero";
import { CatalogTree, type CatalogTreeNode } from "@/components/catalog-site/catalog-tree";
import { CourseBar, CourseClosing, ForVisitors } from "@/components/catalog-site/course-bar";
import { CourseFacts, CourseFit, CourseTitle } from "@/components/catalog-site/course-intro";
import { type CourseKind, getCourseKind } from "@/components/catalog-site/course-kind";
import { COURSE_OUTLINE_ID, CourseOutline } from "@/components/catalog-site/course-outline";
import { CourseQuestions } from "@/components/catalog-site/course-questions";
import { CourseScenes, CourseStatement } from "@/components/catalog-site/course-scenes";
import { JsonLd } from "@/components/public/json-ld";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { getCategoryNames } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getLibraryOutlineStats } from "@/lib/public/library-outline";
import { getCourseUrl } from "@/lib/public/public-canonical";
import { getLessonHref } from "@/lib/public/public-hrefs";
import { getLevelLabels, getTotalDurationLabel } from "@/lib/public/public-labels";
import { breadcrumbJsonLd, courseJsonLd } from "@/lib/public/structured-data";
import { getExamChapterAreas } from "@zoonk/core/catalog/course-plan-example";
import {
  getCoursePromise,
  parseCourseLandingPageContent,
} from "@zoonk/core/courses/course-landing-page";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { EditionNotice } from "./edition-notice";

type Params = { brandSlug: string; courseSlug: string };
type Course = LibraryCourseRoute["course"];
type Outline = LibraryCourseRoute["outline"];

const TREE_LESSONS = 3;

/** A course name this short (German, React) takes the larger headline. */
const LARGE_TITLE_LENGTH = 12;
const NOTE_ID = "course-note";

/**
 * What hangs from the box: the first lessons, each a link, and the whole outline; for a course
 * whose lessons don't exist yet, what happens after the press; for an exam, its own sections.
 */
/** The course's description where it says more than the promise under its headline. */
function getOwnDescription(course: Course): string | null {
  return course.description === getCoursePromise(course) ? null : course.description;
}

/** A course with no lessons yet has only its description to show as what it covers. */
function hasOutlineSection({ course, kind }: { course: Course; kind: CourseKind }): boolean {
  return kind !== "new" || getOwnDescription(course) !== null;
}

async function getTreeNodes({
  areas,
  course,
  kind,
  outline,
  params,
}: {
  areas: ReadonlyMap<string, string> | null;
  course: Course;
  kind: CourseKind;
  outline: Outline;
  params: Params;
}): Promise<CatalogTreeNode[]> {
  const [t, tMarketing] = await Promise.all([getExtracted(), getExtracted("marketing")]);
  const stats = getLibraryOutlineStats(outline);
  const chapters = outline.levels.flatMap((band) => band.chapters);

  const whole: CatalogTreeNode = {
    anchor: COURSE_OUTLINE_ID,
    id: "outline",
    kind:
      kind === "new"
        ? tMarketing("Before you start")
        : t(
            "{chapters, plural, one {# chapter} other {# chapters}} · {lessons, plural, one {# lesson} other {# lessons}}",
            { chapters: stats.chapterCount, lessons: stats.lessonCount },
          ),
    words: kind === "new" ? tMarketing("See what it covers") : tMarketing("See the whole course"),
  };

  if (kind === "new") {
    return [
      { id: "questions", kind: tMarketing("First"), words: tMarketing("A few quick questions") },
      { id: "plan", kind: tMarketing("Then"), words: tMarketing("Your plan, at your level") },
      { id: "lesson", kind: tMarketing("Then"), words: tMarketing("Your first lesson") },
      ...(hasOutlineSection({ course, kind }) ? [whole] : []),
    ];
  }

  const sections = areas ? [...new Set(areas.values())] : [];

  if (sections.length > 1) {
    return [
      ...sections.slice(0, TREE_LESSONS).map((area, index) => {
        const lessons = chapters
          .filter((chapter) => areas?.get(chapter.id) === area)
          .reduce((sum, chapter) => sum + chapter.lessons.length, 0);

        return {
          anchor: COURSE_OUTLINE_ID,
          id: area,
          kind: tMarketing(
            "{lessons, plural, one {Part {number} · # lesson} other {Part {number} · # lessons}}",
            { lessons, number: String(index + 1) },
          ),
          words: area,
        };
      }),
      whole,
    ];
  }

  const lessons = chapters
    .flatMap((chapter) => chapter.lessons.map((lesson) => ({ chapter, lesson })))
    .slice(0, TREE_LESSONS);

  const nodes = await Promise.all(
    lessons.map(async ({ chapter, lesson }, index) => ({
      href: getLessonHref({ ...params, chapterSlug: chapter.slug, lessonSlug: lesson.slug }),
      id: lesson.id,
      kind: tMarketing("Lesson {number} · {duration}", {
        duration: await getTotalDurationLabel(lesson.estimatedMinutes),
        number: String(index + 1),
      }),
      words: lesson.title,
    })),
  );

  return [...nodes, whole];
}

async function CourseOutlineSection({
  areas,
  course,
  kind,
  outline,
  params,
}: {
  areas: ReadonlyMap<string, string> | null;
  course: Course;
  kind: CourseKind;
  outline: Outline;
  params: Params;
}) {
  const [t, tMarketing] = await Promise.all([getExtracted(), getExtracted("marketing")]);
  const stats = getLibraryOutlineStats(outline);
  const duration = await getTotalDurationLabel(stats.totalMinutes);
  const description = getOwnDescription(course);

  const titles: Record<CourseKind, string> = {
    course: tMarketing("The whole course"),
    exam: tMarketing("What's on the test"),
    language: tMarketing("The whole course"),
    new: tMarketing("What it covers"),
  };

  return (
    <section aria-labelledby="outline-title" className="st-sec st-wrap" id={COURSE_OUTLINE_ID}>
      <div className="st-ohead">
        <h2 className="st-h2 st-trim" id="outline-title">
          {titles[kind]}
        </h2>
        <p className="st-gline st-ohead-facts st-trim">
          {kind === "new" ? (
            tMarketing("Lessons are written when you build your plan")
          ) : (
            <FactSegments
              facts={[
                t("{count, plural, one {# chapter} other {# chapters}}", {
                  count: stats.chapterCount,
                }),
                t("{count, plural, one {# lesson} other {# lessons}}", {
                  count: stats.lessonCount,
                }),
                duration,
              ]}
            />
          )}
        </p>
      </div>

      {description && <p className="st-lead st-odesc">{description}</p>}

      {kind !== "new" && (
        <CourseOutline areas={areas} format={course.format} outline={outline} params={params} />
      )}
    </section>
  );
}

export async function LibraryCoursePage({
  locale,
  params,
  route,
}: {
  locale: SupportedLocale;
  params: Params;
  route: LibraryCourseRoute;
}) {
  const { course, outline } = route;
  const stats = getLibraryOutlineStats(outline);
  const courseUrl = getCourseUrl({ ...params, language: course.language });
  const isOtherLanguage = getContentLocale(course.language) !== locale;
  const kind = getCourseKind({ format: course.format, lessonCount: stats.lessonCount });
  const subject = getSubject(course.categories);
  const landingPage = parseCourseLandingPageContent(course.landingPage);

  const [t, tMarketing, levelLabels, subjectNames, areas] = await Promise.all([
    getExtracted(),
    getExtracted("marketing"),
    getLevelLabels({ audience: course.audience }),
    getCategoryNames(),
    getExamChapterAreas(course),
  ]);

  const nodes = await getTreeNodes({ areas, course, kind, outline, params });
  const subjectName = subject === "general" ? null : subjectNames[subject];
  const coursesUrl = getLocalizedUrl({ href: "/courses", language: locale });

  const crumbs: Crumb[] = [
    { href: "/courses", label: t("Courses") },
    ...(subjectName && subject !== "general"
      ? [{ href: `/courses/${subject}` as const, label: subjectName }]
      : []),
  ];

  return (
    <PublicPage
      closing={
        <CourseClosing
          course={course}
          mood={kind === "exam" ? "proud" : "cheer"}
          question={tMarketing("Start at your level.")}
        />
      }
      ownStart
      rootClassName="[&:lang(ja)]:[word-break:auto-phrase]"
    >
      <>
        <PublicViewTracker contentId={course.id} page="course" />

        <JsonLd
          items={[
            courseJsonLd({
              description: course.description ?? landingPage?.valueProposition ?? course.title,
              language: course.language,
              levels: outline.levels.map((band) => levelLabels[band.level]),
              name: course.title,
              totalMinutes: stats.totalMinutes,
              url: courseUrl,
            }),
            breadcrumbJsonLd([
              { name: t("Courses"), url: coursesUrl },
              ...(subjectName && subject !== "general"
                ? [
                    {
                      name: subjectName,
                      url: getLocalizedUrl({ href: `/courses/${subject}`, language: locale }),
                    },
                  ]
                : []),
              { name: course.title, url: courseUrl },
            ]),
          ]}
        />

        {isOtherLanguage && (
          <div className="st-wrap st-edition">
            <EditionNotice courseId={course.id} locale={locale} />
          </div>
        )}

        <CatalogHero
          crumbs={crumbs}
          id={`course-title-${course.id}`}
          large={course.format !== "exam" && course.title.length <= LARGE_TITLE_LENGTH}
          lead={getCoursePromise(course)}
          name={course.format !== "exam"}
          title={<CourseTitle course={course} />}
        >
          <CourseFacts course={course} outline={outline} />
          <CourseBar
            course={course}
            words={
              kind === "new"
                ? tMarketing("A plan of short lessons, starting at your level")
                : tMarketing(
                    "{count, plural, one {# lesson, starting at your level} other {# lessons, starting at your level}}",
                    { count: stats.lessonCount },
                  )
            }
          />
          <CatalogTree
            active={0}
            label={kind === "new" ? tMarketing("What happens next") : t("Lessons")}
            nodes={nodes}
            note={
              <ForVisitors courseId={course.id}>{t("Start free, no account needed.")}</ForVisitors>
            }
            noteId={NOTE_ID}
          />
        </CatalogHero>

        <CourseFit course={course} />
        <CourseStatement kind={kind} />
        <CourseScenes
          courseId={course.id}
          kind={kind}
          lessonCount={stats.lessonCount}
          locale={locale}
          outline={outline}
          params={params}
        />
        {hasOutlineSection({ course, kind }) && (
          <CourseOutlineSection
            areas={areas}
            course={course}
            kind={kind}
            outline={outline}
            params={params}
          />
        )}
        <CourseQuestions
          kind={kind}
          lessonCount={stats.lessonCount}
          totalMinutes={stats.totalMinutes}
        />
      </>
    </PublicPage>
  );
}
