import { getVisitedSite } from "@zoonk/core/brands/sites/get-visited-site";
import {
  COURSE_LIST_CACHE_TAG,
  getAllowanceCacheTag,
  getGoalsCacheTag,
} from "@zoonk/core/cache/tags";
import { listPublishedCourseEditions } from "@zoonk/core/courses/list-published-course-editions";
import { isListingCourse } from "@zoonk/core/courses/listed-course";
import { type AllowanceLimit } from "@zoonk/core/entitlements/contract";
import { findGoalStartLimit } from "@zoonk/core/entitlements/find-goal-start-limit";
import { formatExamName } from "@zoonk/core/exams/exam-name";
import { getCourseQuickTestMinutes } from "@zoonk/core/goals/course-quick-test";
import { findInstrumentChoice } from "@zoonk/core/goals/match-instrument";
import { resolveCourseStartLanguage } from "@zoonk/core/goals/resolve-course-start-language";
import { findCoursePathStart, findStartJob } from "@zoonk/core/goals/start-course-goal";
import {
  getLibraryCourseSummary,
  listLibraryCourseChapters,
} from "@zoonk/core/library/courses/course-chapters";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import {
  GOAL_LIMIT_REASONS,
  type GoalLimitReason,
} from "@zoonk/learn/onboarding/onboarding-actions";
import {
  OnboardingColumn,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingPage,
} from "@zoonk/learn/onboarding/onboarding-frame";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { connection } from "next/server";
import { Suspense } from "react";
import { isStartBlocked } from "../components/course-start/course-start-remedy";
import { type CourseStartFailure } from "../components/course-start/use-course-start";
import { LoginBarLink } from "../components/login-bar-link";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { getGoalLimit } from "../lib/goals/goal-limit-reason";
import {
  CHAPTER_PARAM,
  COURSE_START_ERROR_PARAM,
  JOB_PARAM,
  getCourseStartHref,
} from "../lib/goals/goal-start-hrefs";
import { CourseStartScreen } from "./course-start-screen";
import { OnboardingNotFound } from "./onboarding-not-found";

type Props = RouteProps<"courseId">;

/** Where ✕ leads when no page of ours is behind: each app has its courses at addresses of its own. */
type LeaveHrefs = {
  coursesHref: string;
  getCoursePageHref: (address: { brandSlug: string; courseSlug: string }) => string;
};

const PREVIEW_CHAPTERS = 4;

const LIMIT_REASONS = new Set<string>(GOAL_LIMIT_REASONS);

function isLimitReason(value: string): value is GoalLimitReason {
  return LIMIT_REASONS.has(value);
}

function readParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value ? value : null;
}

function toFailure(error: string | null): CourseStartFailure | null {
  if (!error) {
    return null;
  }

  return isLimitReason(error) ? { reason: error, status: "limitReached" } : { status: "failed" };
}

async function loadStartableCourse(courseId: string) {
  const course = await getLibraryCourseSummary({ courseId });

  const isStartable =
    course &&
    (course.isPublished || course.visibility === "private" || (await isListingCourse(course.id)));

  return isStartable ? course : null;
}

export async function getCourseStartMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();
  const { courseId } = await params;
  const course = await loadStartableCourse(courseId);

  return {
    robots: { follow: false, index: false },
    title: course
      ? t({
          description:
            "[course-heading] Page title for starting the named course as a learning goal.",
          message: "Start {course}",
          values: { course: course.title },
        })
      : t("Start a course"),
  };
}

function toLimitFailure(limit: AllowanceLimit | null): CourseStartFailure | null {
  return limit ? { ...getGoalLimit(limit), status: "limitReached" } : null;
}

async function loadStartChapter({ chapterId, courseId }: { chapterId: string; courseId: string }) {
  "use cache: private";

  const chapters = await listLibraryCourseChapters({ courseId });
  const at = chapters.findIndex((item) => item.id === chapterId && item.lessonCount > 0);
  const chapter = chapters[at];

  if (!chapter) {
    return null;
  }

  const ahead = chapters.slice(at);

  return {
    id: chapter.id,
    plan: {
      chapterCount: ahead.length,
      lessonCount: ahead.reduce((total, item) => total + item.lessonCount, 0),
      shown: ahead.slice(0, PREVIEW_CHAPTERS).map(({ id, title }) => ({ id, title })),
    },
    title: chapter.title,
  };
}

/** Kept for the browser so the page opens from its prefetch; starting checks both learner facts again. */
async function loadCourseStart(courseId: string, language: string, asked: string | null) {
  "use cache: private";

  const session = await getLearnerSession();

  if (session) {
    cacheTag(
      COURSE_LIST_CACHE_TAG,
      getGoalsCacheTag(session.user.id),
      getAllowanceCacheTag(session.user.id),
    );
  }

  const job = await findStartJob({ courseId, job: asked });

  const [course, editions, existing, limit, site] = await Promise.all([
    loadStartableCourse(courseId).then(
      (found) =>
        found && {
          ...found,
          instrument: findInstrumentChoice({ id: found.instrument, language }),
          quickTestMinutes: getCourseQuickTestMinutes(found),
        },
    ),
    listPublishedCourseEditions({ courseId }),
    findCoursePathStart(courseId, job),
    findGoalStartLimit(),
    getVisitedSite(),
  ]);

  // A company's page starts the course it shows, as the company wrote it.
  const start = course
    ? resolveCourseStartLanguage({
        course: { ...course, editions },
        language: site ? undefined : language,
      })
    : null;

  return { course, existing, hasSession: Boolean(session), job, limit, start };
}

type CourseStartViewProps = {
  backHref: string;
  hasSession: boolean;
  screen: React.ComponentProps<typeof CourseStartScreen>;
};

function CourseStartView({ backHref, hasSession, screen }: CourseStartViewProps) {
  return (
    <OnboardingPage
      backHref={backHref}
      barEnd={hasSession ? null : <LoginBarLink className="lg:hidden" edge="end" />}
    >
      <CourseStartScreen {...screen} />
    </OnboardingPage>
  );
}

/** Only a cached wall waits for a live read; an unblocked entry remains fully prefetched. */
async function FreshCourseStart({ locale, ...view }: CourseStartViewProps & { locale: string }) {
  await connection();

  const { id, job } = view.screen.course;

  const [existing, limit] = await Promise.all([findCoursePathStart(id, job), findGoalStartLimit()]);

  if (existing) {
    redirect({
      href: existing.inOnboarding || !existing.isActive ? `/start/${existing.goalId}` : "/learn",
      locale,
    });
  }

  return (
    <CourseStartView {...view} screen={{ ...view.screen, initialFailure: toLimitFailure(limit) }} />
  );
}

async function CourseStartContent({
  coursesHref,
  getCoursePageHref,
  params,
  searchParams,
}: LeaveHrefs & Props) {
  const t = await getExtracted();
  const [{ courseId, lang }, query] = await Promise.all([params, searchParams]);

  const asked = readParam(query[JOB_PARAM]);

  const { course, existing, hasSession, job, limit, start } = await loadCourseStart(
    courseId,
    lang,
    asked,
  );

  if (!course || !start) {
    return <OnboardingNotFound />;
  }

  if (existing) {
    redirect({
      href: existing.inOnboarding || !existing.isActive ? `/start/${existing.goalId}` : "/learn",
      locale: lang,
    });
  }

  if (course.listedAsId) {
    redirect({
      href: getCourseStartHref({ courseId: course.listedAsId, job: asked }),
      locale: lang,
    });
  }

  if (start.kind === "edition") {
    const { id, language } = start.edition;
    const named = await findStartJob({ courseId, job: asked, language });
    redirect({ href: getCourseStartHref({ courseId: id, job: named }), locale: lang });
  }

  const chapterId = start.kind === "same" ? readParam(query[CHAPTER_PARAM]) : null;

  const screen: CourseStartViewProps["screen"] = {
    chapter: chapterId ? await loadStartChapter({ chapterId, courseId }) : null,
    course: {
      id: course.id,
      instrument: course.instrument,
      isLanguage: course.format === "language",
      job,
      quickTestMinutes: course.quickTestMinutes,
      title: formatExamName({ name: course.title, role: job }),
    },
    initialFailure: toLimitFailure(limit) ?? toFailure(readParam(query[COURSE_START_ERROR_PARAM])),
    languageNote:
      start.kind === "learnerLanguage"
        ? t({
            description:
              "Under the level question when a course's language isn't the app's. Both placeholders are language names, as they're written mid-sentence",
            message: "This course is in {courseLanguage}. Your lessons will be in {language}.",
            values: {
              courseLanguage: getLanguageNameInSentence({
                targetLanguage: course.language,
                userLanguage: lang,
              }),
              language: getLanguageNameInSentence({
                targetLanguage: start.language,
                userLanguage: lang,
              }),
            },
          })
        : null,
    note: hasSession ? null : (
      <p className="text-muted-foreground text-sm lg:text-right">
        {t("Start free, no account needed.")}
      </p>
    ),
  };

  const { isPublished, organization, slug, visibility } = course;

  // Only a published, public course has a page of its own.
  const backHref =
    organization && isPublished && visibility === "public"
      ? getCoursePageHref({ brandSlug: organization.slug, courseSlug: slug })
      : coursesHref;

  const view = { backHref, hasSession, screen };
  const cached = <CourseStartView {...view} />;

  return isStartBlocked(screen.initialFailure) ? (
    <Suspense fallback={cached}>
      <FreshCourseStart {...view} locale={lang} />
    </Suspense>
  ) : (
    cached
  );
}

function CourseStartSkeleton({ coursesHref }: Pick<LeaveHrefs, "coursesHref">) {
  return (
    <OnboardingPage backHref={coursesHref}>
      <OnboardingFrame>
        <OnboardingColumn aria-busy="true">
          <OnboardingHeading>
            <Skeleton className="h-5.5 w-32" data-slot="onboarding-subject" />
            <Skeleton className="h-16.5 w-4/5 sm:h-8.25" />
            <Skeleton className="mt-1 h-5 w-3/5" />
          </OnboardingHeading>

          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>

          <Skeleton className="mt-auto h-11 w-full sm:mt-0" />
        </OnboardingColumn>
      </OnboardingFrame>
    </OnboardingPage>
  );
}

/** The page only asks and shows its start button: crawlers follow links too. */
export function CourseStartPage(props: LeaveHrefs & Props) {
  return (
    <Suspense fallback={<CourseStartSkeleton coursesHref={props.coursesHref} />}>
      <CourseStartContent {...props} />
    </Suspense>
  );
}
