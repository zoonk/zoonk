import "server-only";
import { type OnPathLessonStates } from "../../plans/path/open-lesson-states";
import { readReturningKey } from "./returning-lesson";
import { settleOpenSet } from "./settle-stop";

/** Pass over withdrawn lessons. The set settles test results and Undo alongside its active blocks. */
export const writeOpenLessonStates: OnPathLessonStates = async (tx, { goalId, lessons }) => {
  const now = new Date();

  const withdrawn = lessons.flatMap(({ key, status }) =>
    status === "skipped" && !readReturningKey(key) ? [key] : [],
  );

  if (withdrawn.length > 0) {
    await tx.goalSetStop.updateMany({
      data: { finishedAt: now, status: "skipped" },
      where: {
        key: { in: withdrawn },
        kind: "lesson",
        set: { finishedAt: null, goalId },
        status: { in: ["todo", "known"] },
      },
    });
  }

  await settleOpenSet(tx, { goalId, now });
};
