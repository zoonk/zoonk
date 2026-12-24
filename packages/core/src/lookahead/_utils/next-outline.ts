import "server-only";
import { type Goal, and, jsonAt, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getCourseOutlineOwner } from "../../library/curriculum/course-outline-state";
import { readOutlineRun } from "../outline-run";

type OutlineGoal = Pick<Goal, "id" | "userId">;

async function isQueued(goal: OutlineGoal, lessonsAskedAt: number | null) {
  if (lessonsAskedAt === null) {
    return false;
  }

  const owed = await prisma.orm.public.FollowUp.where((row, tools) =>
    and(
      row.failedAt.isNull(),
      jsonAt(tools, row.input, ["lessonsAskedAt"]).eq(lessonsAskedAt),
      row.key.eq(goal.id),
      row.kind.eq("prepareGoalLessons"),
      row.userId.eq(goal.userId),
    ),
  )
    .select("id")
    .first();

  return owed !== null;
}

export async function isNextOutlinePending({
  courses,
  goal,
  lessonsAskedAt,
  skillId,
}: {
  courses: ReadonlyMap<string, string>;
  goal: OutlineGoal & Pick<Goal, "primaryCourseId">;
  lessonsAskedAt: Date | null;
  skillId: string | null;
}): Promise<boolean> {
  const courseId = (skillId && courses.get(skillId)) || goal.primaryCourseId;
  const askedAt = lessonsAskedAt?.getTime() ?? null;

  if (!courseId && askedAt === null) {
    return false;
  }

  const [runId, queued] = await Promise.all([
    courseId ? getCourseOutlineOwner(courseId) : null,
    isQueued(goal, askedAt),
  ]);

  if (queued) {
    return true;
  }

  const { data, error } = await safeAsync(() =>
    readOutlineRun({ courseId, goalId: goal.id, lessonsAskedAt: askedAt, runId }),
  );

  if (error) {
    if (process.env.NEXT_RUNTIME) {
      const { unstable_rethrow } = await import("next/navigation");
      unstable_rethrow(error);
    }

    logWarning("Couldn't check the run preparing the next lessons.", error);
    return runId !== null || askedAt !== null;
  }

  return data;
}
