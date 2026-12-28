import "server-only";
import { type LessonStepCheckInput } from "../contract";
import { findLastLessonFinish } from "./lesson-runs";

type RunAnswer = { input: Pick<LessonStepCheckInput, "answeredAt">; run: { startedAt: Date } };

/** An answer given before its run existed belongs to what the learner was doing then. */
export function answeredFrom({ input, run }: RunAnswer): Date {
  const answeredAt = input.answeredAt ? new Date(input.answeredAt) : run.startedAt;
  return answeredAt < run.startedAt ? answeredAt : run.startedAt;
}

export async function finishedSinceAnswer({
  input,
  lessonId,
  organizationId,
  run,
  userId,
}: RunAnswer & { lessonId: string; organizationId?: string; userId: string }): Promise<boolean> {
  if (!input.answeredAt) {
    return false;
  }

  const finishedAt = await findLastLessonFinish({
    before: run.startedAt,
    lessonId,
    organizationId,
    userId,
  });

  return finishedAt !== null && finishedAt > answeredFrom({ input, run });
}
