import "server-only";
import { type StaffJobItemStatus, type TransactionClient, prisma } from "@zoonk/db";
import { MAX_BATCH_FIXES } from "../content-fixes/batches";

/** The staff job kind these lesson drafting jobs are. */
export const LESSON_ACTIVITIES = "lessonActivities";

type Counts = Record<StaffJobItemStatus, number>;

export type LessonActivitiesJob = {
  id: string;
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
  db: TransactionClient = prisma,
): Promise<LessonActivitiesJob | null> {
  // The job first: it ends only once every lesson did, so its lessons then read as they ended.
  const job = await db.staffJob.findUnique({
    select: { createdAt: true, endedAt: true, id: true },
    where: { id: jobId, kind: LESSON_ACTIVITIES },
  });

  const groups = await db.staffJobItem.groupBy({
    _count: true,
    _sum: { costUsd: true },
    by: ["status"],
    where: { jobId },
  });

  if (!job) {
    return null;
  }

  const counts = { ...EMPTY_COUNTS };

  for (const group of groups) {
    counts[group.status] = group._count;
  }

  return {
    ...job,
    costUsd: groups.reduce((sum, group) => sum + (group._sum.costUsd ?? 0), 0),
    counts,
    lessons: Object.values(counts).reduce((sum, count) => sum + count, 0),
    proposals: job.endedAt ? Math.ceil(counts.drafted / MAX_BATCH_FIXES) : 0,
  };
}
