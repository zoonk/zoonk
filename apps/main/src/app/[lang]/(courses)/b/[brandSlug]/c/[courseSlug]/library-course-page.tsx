import { CatalogHero, type Crumb } from "@/components/catalog-site/catalog-hero";
import { CourseClosing, CourseStart } from "@/components/catalog-site/course-bar";
import { CourseFacts, CourseFit, ExamTitle } from "@/components/catalog-site/course-intro";
import { getCourseKind } from "@/components/catalog-site/course-kind";
import {
  CourseOutlineSection,
  getOwnDescription,
} from "@/components/catalog-site/course-outline-section";
import { CourseQuestions } from "@/components/catalog-site/course-questions";
import { CourseScene } from "@/components/catalog-site/course-scene";
import { CourseKindSection } from "@/components/catalog-site/course-scenes";
import { getCourseTone } from "@/components/catalog-site/course-tone";
import { ExamFacts } from "@/components/catalog-site/exam-facts";
import { readExamJobStarts } from "@/components/catalog-site/exam-job-starts";
import { ExamSyllabus } from "@/components/catalog-site/exam-syllabus";
import { LessonRail } from "@/components/catalog-site/lesson-rail";
import {
  pickSample,
  placeLessons,
  readExamLessons,
  readShownLessons,
} from "@/components/catalog-site/library-lessons";
import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { StartFreeNote } from "@/components/public/start-free-note";
import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { getCategoryNames } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getCourseUrl } from "@/lib/public/public-canonical";
import { getLevelLabels } from "@/lib/public/public-labels";
import { breadcrumbJsonLd, courseJsonLd } from "@/lib/public/structured-data";
import {
  getCoursePromise,
  parseCourseLandingPageContent,
} from "@zoonk/core/courses/course-landing-page";
import { getExamPage } from "@zoonk/core/exams/page/get-exam-page";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { CourseReleaseLabel } from "@zoonk/learn/course/course-release-label";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { em } from "@zoonk/ui/components/poster-field";
import { type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { EditionNotice } from "./edition-notice";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";
import "@/components/public/public-exam.css";

type Params = { brandSlug: string; courseSlug: string };

/** The lessons a visitor sees as posters, the course's first. */
const FIRST_LESSONS = 6;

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
  const courseUrl = getCourseUrl({ ...params, language: course.language });
  const isOtherLanguage = getContentLocale(course.language) !== locale;
  const kind = getCourseKind({ format: course.format, outline });
  const subject = getSubject(course.categories);
  const tone = getCourseTone({ subject, title: course.title });
  const landingPage = parseCourseLandingPageContent(course.landingPage);

  const [t, tMarketing, levelLabels, subjectNames, exam, firstLessons] = await Promise.all([
    getExtracted(),
    getExtracted("marketing"),
    getLevelLabels({ audience: course.audience }),
    getCategoryNames(),
    getExamPage(course),
    kind === "exam"
      ? readExamLessons(course)
      : readShownLessons({
          params,
          placements: outline.levels
            .flatMap((band) => band.chapters)
            .flatMap((chapter) => placeLessons(chapter))
            .slice(0, FIRST_LESSONS)
            .map((placement, index) => ({ ...placement, number: index + 1 })),
        }),
  ]);

  const jobs = await readExamJobStarts(exam);
  const { rail, sample } = pickSample(firstLessons);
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
          jobs={jobs}
          mood={kind === "exam" ? "proud" : "cheer"}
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
      pathname={getCourseHref(params)}
      tone={tone}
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

        <CatalogHero
          crumbs={crumbs}
          detail={
            outline.release && <CourseReleaseLabel release={outline.release} title={course.title} />
          }
          id={`course-title-${course.id}`}
          lead={getCoursePromise(course)}
          name={course.title}
          notice={isOtherLanguage && <EditionNotice courseId={course.id} locale={locale} />}
          scene={<CourseScene cast="zu-wow" course={course} lesson={sample} subject={subject} />}
          title={kind === "exam" && <ExamTitle name={course.title} />}
          tone={tone}
        >
          {exam ? <ExamFacts exam={exam} /> : <CourseFacts course={course} outline={outline} />}
          <CourseStart courseId={course.id} jobs={jobs} />
          <p className="st-note st-cstart-note">
            <StartFreeNote />
          </p>
        </CatalogHero>

        <LessonRail
          label={t("Lessons")}
          lessons={rail}
          title={tMarketing.rich({
            description:
              "On a course's page, over its first lessons: a few minutes after starting, the learner is already doing something. <em> marks the part on its own line.",
            message: "Three minutes in, <em>you’re doing it.</em>",
            values: { em },
          })}
        />
        <CourseKindSection instrument={course.instrument} kind={kind} />
        <CourseFit course={course} kind={kind} />
        {exam && <ExamSyllabus description={getOwnDescription(course)} exam={exam} />}
        {kind !== "exam" && (
          <CourseOutlineSection
            course={course}
            kind={kind}
            outline={outline}
            params={params}
            tone={tone}
          />
        )}
        <CourseQuestions kind={kind} />
      </>
    </PublicPage>
  );
}
