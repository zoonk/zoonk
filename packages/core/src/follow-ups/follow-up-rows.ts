import "server-only";
import { type FollowUp as FollowUpRow, asc, db, eq, matching, sql, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { type OwedFollowUp, followUpSchema } from "./follow-up-contract";

const BATCH = 50;
const OLD_AFTER_MS = 900_000;
const SWEPT_LEARNERS = 1000;

/** A row whose input no longer parses can never run, so it's reported and dropped. */
async function readRow(row: FollowUpRow): Promise<OwedFollowUp | null> {
  const parsed = followUpSchema.safeParse({ input: row.input, kind: row.kind });

  if (parsed.success) {
    return { ...parsed.data, id: row.id, key: row.key, revision: row.revision, userId: row.userId };
  }

  reportFailure("Dropped a follow-up whose input no longer reads", {
    error: parsed.error,
    key: row.kind,
    tags: { "follow-up.id": row.id },
  });

  await db.delete(tables.followUps).where(eq(tables.followUps.id, row.id));
  return null;
}

/** Internal, for the follow-ups workflow: the learner's owed work, oldest first. Reads only. */
export async function listFollowUps(
  userId: string,
  started: readonly Pick<OwedFollowUp, "id" | "revision">[] = [],
): Promise<OwedFollowUp[]> {
  const rows = await db.query.followUps.findMany({
    limit: BATCH,
    orderBy: { requestedAt: "asc" },
    where: {
      ...(started.length > 0 ? { NOT: { OR: [...started] } } : {}),
      failedAt: { isNull: true },
      userId,
    },
  });

  const read = await Promise.all(rows.map((row) => readRow(row)));
  return read.filter((row) => row !== null);
}

/** Keeps the row when the same work was asked for again after it was listed. */
export async function endFollowUp({
  id,
  revision,
}: {
  id: string;
  revision: number;
}): Promise<void> {
  const ended = (
    await db.execute<{ rebuilt: boolean; userId: string }>(sql`
    DELETE FROM follow_ups WHERE id = ${id}::uuid AND revision = ${revision}
    RETURNING user_id AS "userId", kind = 'rebuild_goal_curriculum'::"FollowUpKind" AS rebuilt
  `)
  ).rows;

  for (const row of ended) {
    if (row.rebuilt) {
      revalidateCacheTags([getGoalsCacheTag(row.userId), getLearnerModelCacheTag(row.userId)]);
    }
  }
}

/** Learners whose owed work no run has taken for a while, such as after a start that failed. */
export async function listLearnersWithOldFollowUps(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ userId: tables.followUps.userId })
    .from(tables.followUps)
    .where(
      matching.followUps({
        failedAt: { isNull: true },
        requestedAt: { lt: new Date(Date.now() - OLD_AFTER_MS) },
      }),
    )
    .orderBy(asc(tables.followUps.userId))
    .limit(SWEPT_LEARNERS);

  return rows.map((row) => row.userId);
}
