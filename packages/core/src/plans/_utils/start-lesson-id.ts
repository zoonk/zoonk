import { type Goal, prisma } from "@zoonk/db";
import { findOpening } from "../../goals/find-opening";

async function hasOwnMaterial(goalId: string): Promise<boolean> {
  return (await prisma.goalSource.count({ where: { goalId, origin: "upload" } })) > 0;
}

/** Null once the plan is shown: from then on its own order decides. */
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
  if (goal.planRevealedAt !== null) {
    return null;
  }

  if (goal.openingLessonId) {
    const lesson = await prisma.lesson.findUnique({
      select: { contentStatus: true, setAsideAt: true },
      where: { id: goal.openingLessonId },
    });

    return lesson && lesson.contentStatus !== "failed" && !lesson.setAsideAt
      ? goal.openingLessonId
      : null;
  }

  const found = await findOpening({ ...goal, hasMaterial: await hasOwnMaterial(goal.id) });
  return found?.lesson.id ?? null;
}
