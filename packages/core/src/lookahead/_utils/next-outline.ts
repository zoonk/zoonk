import "server-only";
import { type Goal, db, jsonAt } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getCourseOutlineOwner } from "../../library/curriculum/course-outline-state";
import { readOutlineRun } from "../outline-run";

type OutlineGoal = Pick<Goal, "id" | "userId">;

async function isQueued(goal: OutlineGoal, lessonsAskedAt: number | null) {
  if (lessonsAskedAt === null) {
    return false;
  }

  const owed = await db.query.followUps.findFirst({
    columns: { id: true },
    where: {
      RAW: (row) => jsonAt(row.input, ["lessonsAskedAt"]).eq(lessonsAskedAt),
      failedAt: { isNull: true },
      key: goal.id,
      kind: "prepareGoalLessons",
      userId: goal.userId,
    },
  });

  return Boolean(owed);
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
