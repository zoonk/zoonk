import "server-only";
import { selectPathRelearning } from "../../plans/path/relearn-path";
import { refreshGoalPath } from "../../plans/refresh-goal-path";

export async function restorePathLessons({
  goalId,
  now,
  skillIds,
}: {
  goalId: string;
  now: Date;
  skillIds: readonly string[];
}): Promise<void> {
  if (skillIds.length > 0) {
    await refreshGoalPath({
      goalId,
      now,
      selectUpdate: (context) => selectPathRelearning({ context, skillIds }),
    });
  }
}
