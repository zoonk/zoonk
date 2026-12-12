import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag, io } from "next/cache";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getExamBlueprintCacheTag,
} from "../cache/tags";
import { getExamCalendarDay, getPlanExamDays } from "../exams/_utils/plan-exam-days";
import { loadCourseExam } from "../goals/_utils/course-exam";
import { type CourseExamDays } from "./course-exam-days-contract";

async function getCachedCourseExamDays({
  courseId,
  blueprint,
  blueprintId,
  today,
  timeZone,
}: {
  courseId: string;
  blueprint: { edition: unknown; structure: unknown };
  blueprintId: string;
  today: string;
  timeZone: string;
}): Promise<CourseExamDays | null> {
  "use cache";
  cacheLife("catalog");

  cacheTag(
    getCourseCacheTag(courseId),
    getCourseCurriculumCacheTag(courseId),
    getExamBlueprintCacheTag(blueprintId),
  );

  const found = getPlanExamDays({ blueprint, details: {}, goalDate: null, today });

  return found.days.length > 0
    ? { days: found.days.map((day) => day.date), estimated: found.estimated, timeZone }
    : null;
}

/** Public courses only. Never reads learner data, starts research, or writes. */
export async function getCourseExamDays(courseId: string): Promise<CourseExamDays | null> {
  if (!isUuid(courseId)) {
    return null;
  }

  const id = courseId.toLowerCase();

  const course = await prisma.course.findFirst({
    where: { format: "exam", id, isPublished: true, visibility: "public" },
  });

  if (!course) {
    return null;
  }

  const exam = await loadCourseExam(id);

  if (!exam) {
    return null;
  }

  await io();
  const calendar = getExamCalendarDay({ edition: exam.blueprint.edition, now: new Date() });

  return getCachedCourseExamDays({
    blueprint: { edition: exam.blueprint.edition, structure: exam.blueprint.structure },
    blueprintId: exam.blueprint.id,
    courseId: id,
    ...calendar,
  });
}
