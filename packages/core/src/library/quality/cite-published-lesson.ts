import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { citeScreens } from "../lessons/_utils/checked-version";
import { loadPublishedLessonInputs } from "../lessons/_utils/lesson-writing-inputs";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import { BACKGROUND_TIER, type CheckContext, toTaskAnalytics } from "./_utils/published-versions";

/**
 * Internal workflow bridge for a published version or a staged one, which keeps its citations once
 * it goes live. A failed citation call throws so the workflow step can retry.
 */
export async function citePublishedLesson({
  plan,
  ...context
}: CheckContext & { plan: Pick<LessonCheckPlan, "lesson" | "version"> }): Promise<number> {
  const inputs = await loadPublishedLessonInputs(context.lessonId);

  if (!inputs) {
    return 0;
  }

  const citations = await citeScreens({
    analytics: await toTaskAnalytics(context),
    inputs,
    lesson: plan.lesson,
    serviceTier: BACKGROUND_TIER,
  });

  const cited = citations.flatMap((citation, position) =>
    citation ? [{ citation, position }] : [],
  );

  const count = await db.transaction(async (tx) => {
    let updated = 0;

    for (const { citation, position } of cited) {
      // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
      const { rowCount } = await tx
        .update(tables.steps)
        .set({ sourceId: citation.sourceId, sourcePage: citation.page })
        .where(
          matching.steps({
            lessonId: context.lessonId,
            position,
            retiredAt: { isNull: true },
            version: plan.version,
          }),
        );

      updated += rowCount ?? 0;
    }

    return updated;
  });

  if (count > 0) {
    revalidateCourseContent([getLibraryLessonCacheTag(context.lessonId)]);
  }

  return count;
}
