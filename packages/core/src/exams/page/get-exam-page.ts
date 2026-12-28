import "server-only";
import { type Course } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getExamBlueprintCacheTag,
} from "../../cache/tags";
import { loadCourseExam } from "../../goals/_utils/course-exam";
import { type ExamPageLesson, listSubjectCourseIds, listSubjectLessons } from "./exam-lessons";
import { type ExamPage } from "./exam-page-contract";
import { toExamPage } from "./to-exam-page";

type PageCourse = Pick<Course, "examBlueprintId" | "id" | "language">;

/** The exam a course page is for, for anyone: only what its official notice says. */
async function readExamPage(courseId: string, examBlueprintId: string): Promise<ExamPage | null> {
  "use cache";
  // Its next exam day passes without any write to say so.
  cacheLife("days");
  cacheTag(getCourseCacheTag(courseId), getExamBlueprintCacheTag(examBlueprintId));

  const blueprint = await loadCourseExam(courseId);
  return blueprint && toExamPage({ blueprint, now: new Date() });
}

export async function getExamPage({ examBlueprintId, id }: PageCourse): Promise<ExamPage | null> {
  return examBlueprintId ? readExamPage(id, examBlueprintId) : null;
}

async function readExamLessons(
  examBlueprintId: string,
  language: string,
): Promise<ExamPageLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(getExamBlueprintCacheTag(examBlueprintId));

  const courseIds = await listSubjectCourseIds({ examBlueprintId, language });

  cacheTag(...courseIds.flatMap((id) => [getCourseCacheTag(id), getCourseCurriculumCacheTag(id)]));

  return listSubjectLessons(courseIds);
}

/** How the exam's subjects open, a lesson from each, at the address its own course has. */
export async function listExamPageLessons({
  examBlueprintId,
  language,
}: PageCourse): Promise<ExamPageLesson[]> {
  return examBlueprintId ? readExamLessons(examBlueprintId, language) : [];
}
