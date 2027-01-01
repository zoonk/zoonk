import "server-only";
import { type Course, db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getExamBlueprintCacheTag,
  getExamCacheTag,
} from "../../cache/tags";
import { loadCourseExam } from "../../goals/_utils/course-exam";
import { listExamReadings } from "../../library/exams/find-exam-job";
import { type ExamPageLesson, listSubjectCourseIds, listSubjectLessons } from "./exam-lessons";
import { type ExamPage } from "./exam-page-contract";
import { toExamPage } from "./to-exam-page";

type PageCourse = Pick<Course, "examId" | "id">;

/** The exam a course page is for, for anyone: only what its official notices say. */
async function readExamPage(courseId: string, examId: string): Promise<ExamPage | null> {
  "use cache";
  // Its next exam day passes without any write to say so.
  cacheLife("days");
  cacheTag(getCourseCacheTag(courseId), getExamCacheTag(examId));

  const exam = await loadCourseExam(courseId);

  if (!exam) {
    return null;
  }

  cacheTag(...exam.readings.map(({ id }) => getExamBlueprintCacheTag(id)));

  return toExamPage({ exam, now: new Date() });
}

export async function getExamPage({ examId, id }: PageCourse): Promise<ExamPage | null> {
  return examId ? readExamPage(id, examId) : null;
}

async function readExamLessons(courseId: string, examId: string): Promise<ExamPageLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId), getExamCacheTag(examId));

  const course = await db.query.courses.findFirst({
    columns: { landingPage: false },
    where: { id: courseId },
  });

  if (!course) {
    return [];
  }

  const { language } = course;
  const readings = await listExamReadings({ examId, languages: [language] });
  const readingIds = readings.map(({ id }) => id);
  const courseIds = await listSubjectCourseIds({ language, readingIds });

  cacheTag(
    ...readingIds.map((id) => getExamBlueprintCacheTag(id)),
    ...courseIds.flatMap((id) => [getCourseCacheTag(id), getCourseCurriculumCacheTag(id)]),
  );

  return listSubjectLessons({ course, courseIds, examId });
}

/** How the exam's subjects open, a lesson from each, at the address its own course has. */
export async function listExamPageLessons({ examId, id }: PageCourse): Promise<ExamPageLesson[]> {
  return examId ? readExamLessons(id, examId) : [];
}
