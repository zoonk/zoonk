import "server-only";
import { findChangedLessons } from "@zoonk/ai/tasks/brands/find-changed-lessons";
import { getMainLanguage } from "./_utils/main-language";
import { type ChangedPage } from "./changed-pages";

/** What one call weighs well; a page more lessons read takes several. */
export const LESSONS_PER_CHECK = 15;

export type LessonRewrite = { lessonId: string; reason: string };

/**
 * Internal workflow bridge, one model call. Zoonk pays: the company only asked for its lessons to
 * stay right, and hears about it when one isn't.
 */
export async function findLessonsToRewrite({
  lessons,
  page: { change, isPrivate, organizationId, title },
  workflowRunId,
}: {
  lessons: ChangedPage["lessons"];
  page: Omit<ChangedPage, "lessons">;
  workflowRunId: string;
}): Promise<LessonRewrite[]> {
  const { data } = await findChangedLessons({
    analytics: { contentScope: isPrivate ? "personal" : "shared", traceId: workflowRunId },
    changes: change,
    language: await getMainLanguage(organizationId),
    lessons,
    page: title,
  });

  return data.changed.flatMap(({ lesson, reason }) => {
    const found = lessons[lesson - 1];
    return found ? [{ lessonId: found.id, reason }] : [];
  });
}
