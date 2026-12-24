import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { citeScreens } from "../lessons/_utils/checked-version";
import { loadPublishedLessonInputs } from "../lessons/_utils/lesson-writing-inputs";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import { BACKGROUND_TIER, type CheckContext, toTaskAnalytics } from "./_utils/published-versions";

/** Internal workflow bridge; a failed citation call throws so the workflow step can retry. */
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

  const updates = await prisma.transaction((tx) =>
    Promise.all(
      cited.map(({ citation, position }) =>
        tx.orm.public.Step.where(CURRENT_STEPS)
          .where({ lessonId: context.lessonId, position, version: plan.version })
          .updateAndCount({ sourceId: citation.sourceId, sourcePage: citation.page }),
      ),
    ),
  );

  const count = updates.reduce((total, updated) => total + updated, 0);

  if (count > 0) {
    revalidateCourseContent([getLibraryLessonCacheTag(context.lessonId)]);
  }

  return count;
}
