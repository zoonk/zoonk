import "server-only";
import { type Course } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { unstable_rethrow } from "next/navigation";
import { readExamChapterAreas } from "./_utils/exam-chapter-areas";

type ExampleCourse = Pick<Course, "format" | "id">;

type CoursePathExample = { chapterAreas: Map<string, string> | null };

export async function getExamChapterAreas(course: ExampleCourse) {
  return course.format === "exam" ? readExamChapterAreas(course.id) : null;
}

/** Failures hide the example without caching the failure, so the next request retries. */
export async function getCoursePathExample(course: ExampleCourse): Promise<CoursePathExample> {
  try {
    return { chapterAreas: await getExamChapterAreas(course) };
  } catch (error) {
    // Next's own signals (a prerender's interrupted request) must keep propagating.
    unstable_rethrow(error);
    reportFailure("Course path example failed", { error, tags: { "course.id": course.id } });
    return { chapterAreas: null };
  }
}
