import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../../cache/tags";

/** Thrown inside a write that no longer holds what it publishes, to roll it back. */
export class LessonPublicationLostError extends Error {
  override name = "LessonPublicationLostError";
}

export async function publishVersion(
  lessonId: string,
  write: (tx: TransactionClient) => Promise<number | null>,
): Promise<number | null> {
  const { data: version, error } = await safeAsync(() => db.transaction(write));

  if (error instanceof LessonPublicationLostError) {
    return null;
  }

  if (error) {
    throw error;
  }

  if (version !== null) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return version;
}
