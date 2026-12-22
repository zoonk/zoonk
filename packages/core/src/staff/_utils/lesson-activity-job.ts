import "server-only";
import { type StaffJobItemStatus, type TransactionClient } from "@zoonk/db";
import { MAX_BATCH_FIXES } from "../../content-fixes/batches";
import { type LessonDraftKind } from "../../library/lessons/add-lesson-activities";
import { readStaffJob } from "./staff-job";

/** The staff job kind these lesson drafting jobs are. */
export const LESSON_ACTIVITIES = "lessonActivities";

export const TIP_JOB_PREFIX = "tip:";

type Counts = Record<Exclude<StaffJobItemStatus, "clean" | "flagged">, number>;

export type LessonActivitiesJob = {
  id: string;
  kind: LessonDraftKind;
  createdAt: Date;
  endedAt: Date | null;
  lessons: number;
  counts: Counts;
  costUsd: number;
  /** Files of at most 250 fixes the drafted lessons make, once the job ended. */
  proposals: number;
};

const EMPTY_COUNTS: Counts = { drafted: 0, failed: 0, queued: 0, running: 0, skipped: 0 };

/** A job's progress, for a caller that already checked who may read it. */
export async function readJob(
  jobId: string,
  db?: TransactionClient,
): Promise<LessonActivitiesJob | null> {
  const data = await readStaffJob(jobId, LESSON_ACTIVITIES, db);

  if (!data) {
    return null;
  }

  const { job, groups, costUsd, targets } = data;
  const counts = { ...EMPTY_COUNTS };

  for (const group of groups) {
    if (group.status !== "clean" && group.status !== "flagged") {
      counts[group.status] = group._count;
    }
  }

  return {
    costUsd,
    counts,
    createdAt: job.createdAt,
    endedAt: job.endedAt,
    id: job.id,
    kind: job.key.startsWith(TIP_JOB_PREFIX) ? "tip" : "activities",
    lessons: targets,
    proposals: job.endedAt ? Math.ceil(counts.drafted / MAX_BATCH_FIXES) : 0,
  };
}
