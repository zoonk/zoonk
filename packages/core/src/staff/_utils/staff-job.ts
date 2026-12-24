import "server-only";
import { type TransactionClient, and, executeSql, found, prisma, queryRows, sql } from "@zoonk/db";

export async function listStaffJobLanes({
  jobId,
  maxLanes,
}: {
  jobId: string;
  maxLanes: number;
}): Promise<number[]> {
  const job = await prisma.orm.public.StaffJob.where({ id: jobId })
    .select("endedAt")
    .include("items", (items) => items.count())
    .first();

  if (!job || job.endedAt) {
    return [];
  }

  return Array.from({ length: Math.min(maxLanes, job.items) }, (_, lane) => lane);
}

export async function claimNextStaffJobItem({
  jobId,
  lane,
}: {
  jobId: string;
  lane: number;
}): Promise<string | null> {
  const own = await prisma.orm.public.StaffJobItem.where({ jobId, lane, status: "running" })
    .select("targetId")
    .first();

  if (own) {
    return own.targetId;
  }

  const [claimed] = await queryRows(
    sql`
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
  `,
    { target_id: "pg/text@1" },
  );

  return claimed?.target_id ?? null;
}

export async function endStaffJob(jobId: string): Promise<void> {
  await prisma.orm.public.StaffJob.where((row) =>
    and(
      row.endedAt.isNull(),
      row.id.eq(jobId),
      row.items.none((item) => item.status.in(["queued", "running"])),
    ),
  ).updateAndCount({ endedAt: new Date() });
}

type Admission =
  | { status: "started" | "joined" | "busy"; jobId: string }
  | { status: "limited"; message: string };

export function admitStaffJob({
  key,
  proposerId,
  reserve,
}: {
  key: string;
  proposerId: string;
  reserve: (db: TransactionClient, jobId: string) => Promise<string | null>;
}) {
  return prisma.transaction(async (db): Promise<Admission> => {
    await executeSql(
      sql`SELECT pg_advisory_xact_lock(hashtext('staff_jobs:lesson_activities'))`,
      db,
    );

    const running = await db.orm.public.StaffJob.where({ endedAt: null })
      .select("id", "key", "proposerId")
      .first();

    if (running) {
      const same = running.key === key && running.proposerId === proposerId;
      return { jobId: running.id, status: same ? "joined" : "busy" };
    }

    const job = await db.orm.public.StaffJob.select("id").create({ key, proposerId });
    const limit = await reserve(db, job.id);

    if (limit) {
      await found(db.orm.public.StaffJob.where({ id: job.id }).deleteAll());
      return { message: limit, status: "limited" };
    }

    return { jobId: job.id, status: "started" };
  });
}

export async function readStaffJob(jobId: string, db: TransactionClient = prisma) {
  const job = await db.orm.public.StaffJob.where({ id: jobId })
    .select("createdAt", "endedAt", "id", "key")
    .first();

  if (!job) {
    return null;
  }

  const groups = await db.orm.public.StaffJobItem.where({ jobId })
    .groupBy("status")
    .aggregate((items) => ({ costUsd: items.sum("costUsd"), count: items.count() }));

  return {
    costUsd: groups.reduce((sum, group) => sum + (group.costUsd ?? 0), 0),
    groups,
    job,
    targets: groups.reduce((sum, group) => sum + group.count, 0),
  };
}
