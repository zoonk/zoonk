import "server-only";
import { type Course } from "@zoonk/db";
import { daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { reportFailure } from "@zoonk/utils/logger";
import { cacheLife, cacheTag, io } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../cache/tags";
import { readExamChapterAreas } from "./_utils/exam-chapter-areas";
import { getCourseExamDays } from "./course-exam-days";
import { type CourseExamDays } from "./course-exam-days-contract";

type UpcomingExam = { days: string[]; daysLeft: number; estimated: boolean; timeZone: string };

type ExampleCourse = Pick<Course, "format" | "id">;

type CoursePathExample = { chapterAreas: Map<string, string> | null; exam: UpcomingExam | null };

function getUpcomingExam({
  found,
  now,
}: {
  found: CourseExamDays | null;
  now: Date;
}): UpcomingExam | null {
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

export async function getExamChapterAreas(course: ExampleCourse) {
  return course.format === "exam" ? readExamChapterAreas(course.id) : null;
}

/**
 * The exam days and chapter areas it reads are cached by the day they were worked out on, so the
 * clock is read here, outside any of them.
 */
async function readCoursePathExample({
  course,
  examDays,
}: {
  course: ExampleCourse;
  examDays?: CourseExamDays | null;
}): Promise<CoursePathExample> {
  await io();
  const now = new Date();
  const isExam = course.format === "exam";

  const [found, chapterAreas] = await Promise.all([
    isExam && examDays === undefined ? getCourseExamDays(course.id) : (examDays ?? null),
    getExamChapterAreas(course),
  ]);

  return { chapterAreas, exam: isExam ? getUpcomingExam({ found, now }) : null };
}

/** Failures hide the example without caching the failure, so the next request retries. */
async function withoutFailure(
  courseId: string,
  read: () => Promise<CoursePathExample>,
): Promise<CoursePathExample> {
  try {
    return await read();
  } catch (error) {
    // Next's own signals (a prerender's interrupted request) must keep propagating.
    unstable_rethrow(error);
    reportFailure("Course path example failed", { error, tags: { "course.id": courseId } });
    return { chapterAreas: null, exam: null };
  }
}

/** Worked out for each request; a caller that already read the course's exam days passes them. */
export async function getCoursePathExample(
  course: ExampleCourse,
  examDays?: CourseExamDays | null,
): Promise<CoursePathExample> {
  return withoutFailure(course.id, () =>
    readCoursePathExample({ course, ...(examDays !== undefined && { examDays }) }),
  );
}

async function getCachedPageCoursePathExample(course: ExampleCourse): Promise<CoursePathExample> {
  "use cache";
  // An exam's days left count down, so its page is worked out again daily.
  if (course.format === "exam") {
    cacheLife("days");
  } else {
    cacheLife("catalog");
  }

  cacheTag(getCourseCacheTag(course.id), getCourseCurriculumCacheTag(course.id));

  return readCoursePathExample({ course });
}

/**
 * For a page prerendered as long as its reads: the example is as old as the page (up to a day for an
 * exam course), so the page counts the days left again in the browser.
 */
export async function getPageCoursePathExample(course: ExampleCourse): Promise<CoursePathExample> {
  return withoutFailure(course.id, () =>
    getCachedPageCoursePathExample({ format: course.format, id: course.id }),
  );
}
