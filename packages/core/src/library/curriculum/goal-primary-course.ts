import "server-only";
import { type CourseFormat, type GoalKind, db, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";

export function getGoalCourseFormat({
  kind,
  ownerId,
  wholeExam = false,
}: {
  kind: GoalKind;
  ownerId: string | null;
  wholeExam?: boolean;
}): CourseFormat {
  if (ownerId) {
    return "personalized";
  }

  if (kind === "exam" && wholeExam) {
    return "exam";
  }

  return kind === "language" ? "language" : "core";
}

/** Keeps a primary course the goal already has, unless `replace` asks for this one instead. */
export async function setGoalPrimaryCourse({
  courseId,
  goalId,
  replace = false,
}: {
  courseId: string;
  goalId: string;
  replace?: boolean;
}): Promise<void> {
  const goal = await db.query.goals.findFirst({ columns: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return;
  }

  const marker = { goalIds: [goalId], planInputs: true, userId: goal.userId };

  const count = await writeLearnerChange(marker, async (tx) => {
    const updated = await tx
      .update(tables.goals)
      .set({ primaryCourseId: courseId })
      .where(
        matching.goals({
          OR: replace
            ? [{ primaryCourseId: { isNull: true } }, { primaryCourseId: { ne: courseId } }]
            : [{ primaryCourseId: { isNull: true } }],
          id: goalId,
        }),
      );

    return updated.rowCount || unchanged(0);
  });

  if (count > 0) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
}
