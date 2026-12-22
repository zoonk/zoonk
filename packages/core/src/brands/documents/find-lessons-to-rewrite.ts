import "server-only";
import { findChangedLessons } from "@zoonk/ai/tasks/brands/find-changed-lessons";
import { getMainLanguage } from "./_utils/main-language";
import { type ChangedPage, loadLessonsToCheck } from "./changed-pages";

export type LessonRewrite = { lessonId: string; reason: string };

/**
 * Internal workflow bridge, one model call. Zoonk pays: the company only asked for its lessons to
 * stay right, and hears about it when one isn't.
 */
export async function findLessonsToRewrite({
  lessonIds,
  page,
  workflowRunId,
}: {
  lessonIds: readonly string[];
  page: Omit<ChangedPage, "lessonIds">;
  workflowRunId: string;
}): Promise<LessonRewrite[]> {
  const lessons = await loadLessonsToCheck({ lessonIds, page });

  if (lessons.length === 0) {
    return [];
  }

  const { change, isPrivate, organizationId, title } = page;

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
