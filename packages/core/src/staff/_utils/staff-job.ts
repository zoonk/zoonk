import "server-only";
import { type StaffJobKind, type TransactionClient, prisma } from "@zoonk/db";

export async function listStaffJobLanes({
  jobId,
  kind,
  maxLanes,
}: {
  jobId: string;
  kind: StaffJobKind;
  maxLanes: number;
}): Promise<number[]> {
  const job = await prisma.staffJob.findUnique({
    select: { _count: { select: { items: true } }, endedAt: true },
    where: { id: jobId, kind },
  });

  if (!job || job.endedAt) {
    return [];
  }

  return Array.from({ length: Math.min(maxLanes, job._count.items) }, (_, lane) => lane);
}

export async function claimNextStaffJobItem({
  jobId,
  lane,
}: {
  jobId: string;
  lane: number;
}): Promise<string | null> {
  const own = await prisma.staffJobItem.findFirst({
    select: { targetId: true },
    where: { jobId, lane, status: "running" },
  });

  if (own) {
    return own.targetId;
  }

  const [claimed] = await prisma.$queryRaw<{ target_id: string }[]>`
    UPDATE staff_job_items AS item
    SET status = 'running', lane = ${lane}
    WHERE item.job_id = ${jobId}::uuid AND item.target_id = (
      SELECT target_id FROM staff_job_items
      WHERE job_id = ${jobId}::uuid AND status = 'queued'
      ORDER BY position
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING item.target_id
  `;

  return claimed?.target_id ?? null;
}

export async function endStaffJob(jobId: string): Promise<void> {
  await prisma.staffJob.updateMany({
    data: { endedAt: new Date() },
    where: { endedAt: null, id: jobId, items: { none: { status: { in: ["queued", "running"] } } } },
  });
}

type Admission =
  | { status: "started" | "joined" | "busy"; jobId: string }
  | { status: "limited"; message: string };

export function admitStaffJob({
  key,
  kind,
  proposerId,
  reserve,
}: {
  key: string;
  kind: StaffJobKind;
  proposerId: string;
  reserve: (db: TransactionClient, jobId: string) => Promise<string | null>;
}) {
  const lock = {
    clipAudit: "staff_jobs:clip_audit",
    examWording: "staff_jobs:exam_wording",
    lessonActivities: "staff_jobs:lesson_activities",
  }[kind];

  return prisma.$transaction(async (db): Promise<Admission> => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lock}))`;

    const running = await db.staffJob.findFirst({
      select: { id: true, key: true, proposerId: true },
      where: { endedAt: null, kind },
    });

    if (running) {
      const same = running.key === key && running.proposerId === proposerId;
      return { jobId: running.id, status: same ? "joined" : "busy" };
    }

    const job = await db.staffJob.create({ data: { key, kind, proposerId }, select: { id: true } });
    const limit = await reserve(db, job.id);

    if (limit) {
      await db.staffJob.delete({ where: { id: job.id } });
      return { message: limit, status: "limited" };
    }

    return { jobId: job.id, status: "started" };
  });
}

export async function readStaffJob(
  jobId: string,
  kind: StaffJobKind,
  db: TransactionClient = prisma,
) {
  const job = await db.staffJob.findUnique({
    select: { createdAt: true, endedAt: true, id: true, key: true },
    where: { id: jobId, kind },
  });

  if (!job) {
    return null;
  }

  const groups = await db.staffJobItem.groupBy({
    _count: true,
    _sum: { costUsd: true },
    by: ["status"],
    where: { jobId },
  });

  return {
    costUsd: groups.reduce((sum, group) => sum + (group._sum.costUsd ?? 0), 0),
    groups,
    job,
    targets: groups.reduce((sum, group) => sum + group._count, 0),
  };
}
