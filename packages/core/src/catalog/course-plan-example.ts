import "server-only";
import { type Course } from "@zoonk/db";
import { daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { logError } from "@zoonk/utils/logger";
import { cacheLife, cacheTag, io } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../cache/tags";
import { estimateCoursePlan } from "./course-estimate";
import { getCourseExamDays } from "./course-exam-days";
import { type CourseExamDays } from "./course-exam-days-contract";
import {
  type CoursePlanExample,
  hasStudyToShow,
  isDatedEstimate,
} from "./course-plan-example-contract";

const WEEKDAYS = 5;
const STUDY_DAYS = Array.from({ length: WEEKDAYS }, (_, index) => index + 1);

const QUARTER_HOUR = 15;

const DEFAULT_COURSE_PACE = QUARTER_HOUR;
const DEFAULT_EXAM_PACE = 30;

const ISO_DAY_LENGTH = 10;

type ExampleCourse = Pick<Course, "format" | "id">;

function getUpcomingExam({
  found,
  now,
}: {
  found: CourseExamDays | null;
  now: Date;
}): CoursePlanExample["exam"] {
  if (!found) {
    return null;
  }

  const today = getIsoDay({ now, timeZone: found.timeZone });
  const days = found.days.filter((day) => day >= today);
  const [first] = days;

  return first
    ? {
        days,
        daysLeft: daysBetweenIsoDays({ from: today, to: first }),
        estimated: found.estimated,
        timeZone: found.timeZone,
      }
    : null;
}

/**
 * The exam days and estimates it reads are cached by the day they were worked out on, so the clock
 * is read here, outside any of them.
 */
async function readCoursePlanExample({
  course,
  examDays,
}: {
  course: ExampleCourse;
  examDays?: CourseExamDays | null;
}): Promise<CoursePlanExample> {
  await io();
  const now = new Date();

  const exam =
    course.format === "exam"
      ? getUpcomingExam({
          found: examDays === undefined ? await getCourseExamDays(course.id) : examDays,
          now,
        })
      : null;

  const targetDate = exam?.days[0] ?? null;
  const minutes = targetDate ? DEFAULT_EXAM_PACE : DEFAULT_COURSE_PACE;

  // The exam-zone countdown may still show tomorrow when no UTC study day remains.
  if (targetDate && targetDate <= now.toISOString().slice(0, ISO_DAY_LENGTH)) {
    return { exam, pace: null };
  }

  const estimate = await estimateCoursePlan({
    courseId: course.id,
    dailyMinutes: minutes,
    studyDays: STUDY_DAYS,
    ...(targetDate && { targetDate }),
  });

  return { exam, pace: estimate && hasStudyToShow(estimate) ? { estimate, minutes } : null };
}

/** Failures hide the example without caching the failure, so the next request retries. */
async function withoutFailure(
  courseId: string,
  read: () => Promise<CoursePlanExample>,
): Promise<CoursePlanExample> {
  try {
    return await read();
  } catch (error) {
    // Next's own signals (a prerender's interrupted request) must keep propagating.
    unstable_rethrow(error);
    logError("Course plan example failed", { courseId, error });

    return { exam: null, pace: null };
  }
}

/** Worked out for each request; a caller that already read the course's exam days passes them. */
export async function getCoursePlanExample(
  course: ExampleCourse,
  examDays?: CourseExamDays | null,
): Promise<CoursePlanExample> {
  return withoutFailure(course.id, () =>
    readCoursePlanExample({ course, ...(examDays !== undefined && { examDays }) }),
  );
}

async function getCachedPageCoursePlanExample(course: ExampleCourse): Promise<CoursePlanExample> {
  "use cache";
  // An exam's example counts what fits before the exam day, so its page is worked out again daily.
  if (course.format === "exam") {
    cacheLife("days");
  } else {
    cacheLife("catalog");
  }

  cacheTag(getCourseCacheTag(course.id), getCourseCurriculumCacheTag(course.id));

  return readCoursePlanExample({ course });
}

/**
 * For a page prerendered as long as its reads: the example is as old as the page (up to a day for an
 * exam course), so the page counts the days left again in the browser.
 */
export async function getPageCoursePlanExample(course: ExampleCourse): Promise<CoursePlanExample> {
  return withoutFailure(course.id, () =>
    getCachedPageCoursePlanExample({ format: course.format, id: course.id }),
  );
}

function getChapterAreas(plan: CoursePlanExample): Map<string, string> | null {
  const estimate = plan.pace?.estimate;

  if (
    !estimate ||
    !isDatedEstimate(estimate) ||
    estimate.chapters.some((chapter) => !chapter.area)
  ) {
    return null;
  }

  return new Map(estimate.chapters.map((chapter) => [chapter.chapterId, chapter.area ?? ""]));
}

export async function getExamChapterAreas(
  course: ExampleCourse,
): Promise<Map<string, string> | null> {
  return course.format === "exam" ? getChapterAreas(await getPageCoursePlanExample(course)) : null;
}
