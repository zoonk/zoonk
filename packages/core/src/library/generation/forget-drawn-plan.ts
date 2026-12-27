import "server-only";
import { db, matching, tables } from "@zoonk/db";

/**
 * Internal workflow bridge: opens a lesson's plan again for the run writing it, when its drawing
 * didn't come out whole.
 */
export async function forgetDrawnPlan({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<void> {
  await db
    .update(tables.lessons)
    .set({ spec: null, specRunId: null, specStatus: "pending" })
    .where(
      matching.lessons({ contentRunId: workflowRunId, contentStatus: "running", id: lessonId }),
    );
}
