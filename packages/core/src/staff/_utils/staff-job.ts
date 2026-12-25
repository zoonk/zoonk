import "server-only";
import {
  type TransactionClient,
  count,
  db,
  eq,
  foundRow,
  matching,
  sql,
  sum,
  tables,
} from "@zoonk/db";

export async function listStaffJobLanes({
  jobId,
  maxLanes,
}: {
  jobId: string;
  maxLanes: number;
}): Promise<number[]> {
  const job = await db.query.staffJobs.findFirst({
    columns: { endedAt: true },
    where: { id: jobId },
    with: { items: { columns: { targetId: true }, limit: maxLanes, orderBy: { position: "asc" } } },
  });

  return job && !job.endedAt ? job.items.map((_item, lane) => lane) : [];
}

export async function claimNextStaffJobItem({
  jobId,
  lane,
}: {
  jobId: string;
  lane: number;
}): Promise<string | null> {
  const own = await db.query.staffJobItems.findFirst({
    columns: { targetId: true },
    where: { jobId, lane, status: "running" },
  });

  if (own) {
    return own.targetId;
  }

  const [claimed] = (
    await db.execute<{ target_id: string }>(sql`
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
  `)
  ).rows;

  return claimed?.target_id ?? null;
}

export async function endStaffJob(jobId: string): Promise<void> {
  await db
    .update(tables.staffJobs)
    .set({ endedAt: new Date() })
    .where(
      matching.staffJobs({
        NOT: { items: { status: { in: ["queued", "running"] } } },
        endedAt: { isNull: true },
        id: jobId,
      }),
    );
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
  reserve: (client: TransactionClient, jobId: string) => Promise<string | null>;
}) {
  return db.transaction(async (client): Promise<Admission> => {
    await client.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('staff_jobs:lesson_activities'))`,
    );

    const running = await client.query.staffJobs.findFirst({
      columns: { id: true, key: true, proposerId: true },
      where: { endedAt: { isNull: true } },
    });

    if (running) {
      const same = running.key === key && running.proposerId === proposerId;
      return { jobId: running.id, status: same ? "joined" : "busy" };
    }

    const job = foundRow(
      await client
        .insert(tables.staffJobs)
        .values({ key, proposerId })
        .returning({ id: tables.staffJobs.id }),
    );

    const limit = await reserve(client, job.id);

    if (limit) {
      foundRow(
        await client
          .delete(tables.staffJobs)
          .where(eq(tables.staffJobs.id, job.id))
          .returning({ id: tables.staffJobs.id }),
      );

      return { message: limit, status: "limited" };
    }

    return { jobId: job.id, status: "started" };
  });
}

export async function readStaffJob(jobId: string, client: TransactionClient = db) {
  const job = await client.query.staffJobs.findFirst({
    columns: { createdAt: true, endedAt: true, id: true, key: true },
    where: { id: jobId },
  });

  if (!job) {
    return null;
  }

  const groups = await client
    .select({
      costUsd: sum(tables.staffJobItems.costUsd).mapWith(Number),
      count: count(),
      status: tables.staffJobItems.status,
    })
    .from(tables.staffJobItems)
    .where(eq(tables.staffJobItems.jobId, jobId))
    .groupBy(tables.staffJobItems.status);

  return {
    costUsd: groups.reduce((total, group) => total + (group.costUsd ?? 0), 0),
    groups,
    job,
    targets: groups.reduce((total, group) => total + group.count, 0),
  };
}
