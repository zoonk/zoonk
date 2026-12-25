import { type Goal, db, matching, tables } from "@zoonk/db";
import { findOpening } from "../../goals/find-opening";

async function hasOwnMaterial(goalId: string): Promise<boolean> {
  return (
    (await db.$count(tables.goalSources, matching.goalSources({ goalId, origin: "upload" }))) > 0
  );
}

/** The lesson written for the goal, or before its plan is shown one found for it. */
export async function findStartLessonId(
  goal: Pick<
    Goal,
    | "audience"
    | "contentCountry"
    | "details"
    | "id"
    | "kind"
    | "language"
    | "openingLessonId"
    | "planRevealedAt"
    | "primaryCourseId"
    | "productId"
    | "targetLanguage"
    | "title"
    | "userId"
  >,
): Promise<string | null> {
  if (goal.openingLessonId) {
    const lesson = await db.query.lessons.findFirst({
      columns: { contentStatus: true, setAsideAt: true },
      where: { id: goal.openingLessonId },
    });

    return lesson && lesson.contentStatus !== "failed" && !lesson.setAsideAt
      ? goal.openingLessonId
      : null;
  }

  if (goal.planRevealedAt !== null) {
    return null;
  }

  const found = await findOpening({ ...goal, hasMaterial: await hasOwnMaterial(goal.id) });
  return found?.lesson.id ?? null;
}
