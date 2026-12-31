import "server-only";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getLearn } from "@zoonk/core/view-models/learn/get-learn";
import { getStudyTimeZone } from "../learner/learner-clock";

/**
 * The stop Learn leads with in the open goal. Null when it leads with something else, such as the
 * exam's day, or with lessons nobody has outlined yet.
 */
export async function readNextStop(): Promise<GoalStop | null> {
  const result = await getLearn({ timeZone: await getStudyTimeZone() });

  if (result.status !== "ready" || result.learn.cover !== "stop") {
    return null;
  }

  const { next } = result.learn;
  return next?.kind === "lesson" && !next.lessonId ? null : next;
}
