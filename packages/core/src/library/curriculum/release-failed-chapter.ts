import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCurriculumCacheTag } from "../../cache/tags";
import { finishLibraryGeneration } from "../claims/generation-claim";

/** A chapter with no lessons leaves the course it was just added to, so its level is written again. */
export async function releaseFailedChapter({
  chapterId,
  courseId,
  kept,
  workflowRunId,
}: {
  chapterId: string;
  courseId: string;
  kept: boolean;
  workflowRunId: string;
}): Promise<void> {
  // The placement goes first, while the run still holds the chapter, so a retry repeats what's left.
  if (!kept) {
    await db
      .delete(tables.courseChapters)
      .where(
        matching.courseChapters({
          chapter: { outlineRunId: workflowRunId, outlineStatus: "running" },
          chapterId,
          courseId,
        }),
      );

    revalidateCourseContent([getCourseCurriculumCacheTag(courseId)]);
  }

  await finishLibraryGeneration({
    id: chapterId,
    status: "failed",
    target: "chapterOutline",
    workflowRunId,
  });
}
