import "server-only";
import { type StaffJobItemStatus, count, db, eq, sum, tables } from "@zoonk/db";
import { MAX_BATCH_FIXES } from "../../content-fixes/batches";
import { type LessonDraftKind } from "../../library/lessons/add-lesson-activities";

export const TIP_JOB_PREFIX = "tip:";

type Counts = Record<StaffJobItemStatus, number>;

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
export async function readJob(jobId: string): Promise<LessonActivitiesJob | null> {
  const job = await db.query.staffJobs.findFirst({
    columns: { createdAt: true, endedAt: true, id: true, key: true },
    where: { id: jobId },
  });

  if (!job) {
    return null;
  }

  const groups = await db
    .select({
      costUsd: sum(tables.staffJobItems.costUsd).mapWith(Number),
      count: count(),
      status: tables.staffJobItems.status,
    })
    .from(tables.staffJobItems)
    .where(eq(tables.staffJobItems.jobId, jobId))
    .groupBy(tables.staffJobItems.status);

  const counts = { ...EMPTY_COUNTS };

  for (const group of groups) {
    counts[group.status] = group.count;
  }

  return {
    costUsd: groups.reduce((total, group) => total + (group.costUsd ?? 0), 0),
    counts,
    createdAt: job.createdAt,
    endedAt: job.endedAt,
    id: job.id,
    kind: job.key.startsWith(TIP_JOB_PREFIX) ? "tip" : "activities",
    lessons: groups.reduce((total, group) => total + group.count, 0),
    proposals: job.endedAt ? Math.ceil(counts.drafted / MAX_BATCH_FIXES) : 0,
  };
}
