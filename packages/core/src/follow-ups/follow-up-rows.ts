import "server-only";
import { type FollowUp as FollowUpRow, and, not, prisma, queryRows, sql } from "@zoonk/db";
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

  await prisma.orm.public.FollowUp.where({ id: row.id }).deleteAndCount();
  return null;
}

/** Internal, for the follow-ups workflow: the learner's owed work, oldest first. Reads only. */
export async function listFollowUps(
  userId: string,
  started: readonly Pick<OwedFollowUp, "id" | "revision">[] = [],
): Promise<OwedFollowUp[]> {
  const rows = await prisma.orm.public.FollowUp.where({ failedAt: null, userId })
    .with(
      (query) =>
        started.length > 0 &&
        query.where((row) =>
          and(
            ...started.map(({ id, revision }) =>
              not(and(row.id.eq(id), row.revision.eq(revision))),
            ),
          ),
        ),
    )
    .orderBy((row) => row.requestedAt.asc())
    .limit(BATCH)
    .all();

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
  const ended = await queryRows(
    sql`
    DELETE FROM follow_ups WHERE id = ${id}::uuid AND revision = ${revision}
    RETURNING user_id AS "userId", kind = 'rebuild_goal_curriculum'::"FollowUpKind" AS rebuilt
  `,
    { rebuilt: "pg/bool@1", userId: "pg/text@1" },
  );

  for (const row of ended) {
    if (row.rebuilt) {
      revalidateCacheTags([getGoalsCacheTag(row.userId), getLearnerModelCacheTag(row.userId)]);
    }
  }
}

/** Learners whose owed work no run has taken for a while, such as after a start that failed. */
export async function listLearnersWithOldFollowUps(): Promise<string[]> {
  const rows = await prisma.orm.public.FollowUp.where({ failedAt: null })
    .where((row) => row.requestedAt.lt(new Date(Date.now() - OLD_AFTER_MS)))
    .groupBy("userId")
    .orderBy((row) => row.userId.asc())
    .limit(SWEPT_LEARNERS)
    .aggregate((aggregate) => ({ owed: aggregate.count() }));

  return rows.map((row) => row.userId);
}
