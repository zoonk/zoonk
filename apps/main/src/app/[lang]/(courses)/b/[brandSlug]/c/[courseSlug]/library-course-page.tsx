import { CatalogHero } from "@/components/catalog-site/catalog-hero";
import { CourseClosing, CourseStart } from "@/components/catalog-site/course-bar";
import {
  CourseFacts,
  CourseFit,
  ExamTitle,
  FirstLessonsTitle,
} from "@/components/catalog-site/course-intro";
import { getCourseKind } from "@/components/catalog-site/course-kind";
import {
  CourseOutlineSection,
  getOwnDescription,
} from "@/components/catalog-site/course-outline-section";
import { CourseQuestions } from "@/components/catalog-site/course-questions";
import { CourseScene } from "@/components/catalog-site/course-scene";
import { CourseKindSection } from "@/components/catalog-site/course-scenes";
import { getCourseTone } from "@/components/catalog-site/course-tone";
import { ExamPageFacts } from "@/components/catalog-site/exam-facts";
import { readExamJobStarts } from "@/components/catalog-site/exam-job-starts";
import { ExamOrder } from "@/components/catalog-site/exam-order";
import { ExamSyllabus } from "@/components/catalog-site/exam-syllabus";
import { LessonRail } from "@/components/catalog-site/lesson-rail";
import {
  pickSample,
  placeLessons,
  readExamLessons,
  readShownLessons,
} from "@/components/catalog-site/library-lessons";
import { AfterSection } from "@/components/marketing/after-section";
import { CostSection } from "@/components/marketing/cost-section";
import { PaySection } from "@/components/marketing/pay-section";
import { getShownPay } from "@/components/marketing/shown-pay";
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

  const [jobs, pay] = await Promise.all([
    readExamJobStarts(exam),
    exam && getShownPay({ exam, locale }),
  ]);

  const { rail, sample } = pickSample(firstLessons);

  const subjectName = subject === "general" ? null : subjectNames[subject];

  const crumbs = [
    { href: "/courses", label: t("Courses") } as const,
    ...(subjectName ? [{ href: `/courses/${subject}`, label: subjectName } as const] : []),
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
              ...crumbs.map(({ href, label }) => ({
                name: label,
                url: getLocalizedUrl({ href, language: locale }),
              })),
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
          {exam ? <ExamPageFacts exam={exam} /> : <CourseFacts course={course} outline={outline} />}
          <CourseStart courseId={course.id} jobs={jobs} />
          <p className="st-note st-cstart-note">
            <StartFreeNote />
          </p>
        </CatalogHero>

        {exam && <ExamOrder exam={exam} tone={tone} />}
        {pay && <PaySection exam={course.title} pay={pay} tone="blue" />}
        <LessonRail label={t("Lessons")} lessons={rail} title={<FirstLessonsTitle kind={kind} />} />
        <CourseKindSection instrument={course.instrument} kind={kind} />
        {kind !== "exam" && <CourseFit course={course} kind={kind} />}
        <AfterSection
          course={{ lessons: rail.map(({ title }) => title), speaks: kind === "language" }}
        />
        {!pay && <CostSection tone="blue" />}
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
