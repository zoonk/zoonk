import "server-only";
import { type CourseFormat, type GoalKind, and, or, prisma } from "@zoonk/db";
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
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).select("userId").first();

  if (!goal) {
    return;
  }

  const marker = { goalIds: [goalId], planInputs: true, userId: goal.userId };

  const count = await writeLearnerChange(marker, async (tx) => {
    const updated = await tx.orm.public.Goal.where((row) =>
      and(
        row.id.eq(goalId),
        or(row.primaryCourseId.isNull(), ...(replace ? [row.primaryCourseId.neq(courseId)] : [])),
      ),
    ).updateAndCount({ primaryCourseId: courseId });

    return updated > 0 ? updated : unchanged(0);
  });

  if (count > 0) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
}
