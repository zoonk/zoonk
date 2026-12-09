import "server-only";
import { type Course } from "@zoonk/db";
import { daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { logError } from "@zoonk/utils/logger";
import { cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../cache/tags";
import { readExamChapterAreas } from "./_utils/exam-chapter-areas";
import { getCourseExamDays } from "./course-exam-days";

type UpcomingExam = { days: string[]; daysLeft: number; estimated: boolean; timeZone: string };

const ISO_HOUR_LENGTH = 13;

async function getUpcomingExam(courseId: string): Promise<UpcomingExam | null> {
  const found = await getCourseExamDays(courseId);

  if (!found) {
    return null;
  }

  const today = getIsoDay({ now: new Date(), timeZone: found.timeZone });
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

type ExampleCourse = Pick<Course, "format" | "id" | "updatedAt">;

type ExampleBasis = {
  contentRevision: Date;
  courseId: string;
  exam: UpcomingExam | null;
  /** UTC day and hour; the serialized exam also keys its zone and edition days. */
  hour: string;
};

async function getCachedExampleBasis(course: ExampleCourse): Promise<ExampleBasis> {
  "use cache";
  cacheTag(getCourseCacheTag(course.id), getCourseCurriculumCacheTag(course.id));
  const exam = course.format === "exam" ? await getUpcomingExam(course.id) : null;

  return {
    contentRevision: course.updatedAt,
    courseId: course.id,
    exam,
    hour: new Date().toISOString().slice(0, ISO_HOUR_LENGTH),
  };
}

export async function getExamChapterAreas(course: ExampleCourse) {
  return course.format === "exam" ? readExamChapterAreas(course.id) : null;
}

export async function getCoursePathExample(course: ExampleCourse) {
  try {
    const [basis, chapterAreas] = await Promise.all([
      getCachedExampleBasis(course),
      getExamChapterAreas(course),
    ]);

    return { chapterAreas, exam: basis.exam };
  } catch (error) {
    unstable_rethrow(error);
    logError("Course path example failed", { courseId: course.id, error });
    return { chapterAreas: null, exam: null };
  }
}
