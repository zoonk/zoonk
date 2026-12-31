import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { LESSON_RUN_KINDS, type RunsOf, findCountedGoals } from "./lesson-runs";

/** Internal: `userId` comes from the session. A subquery of every lesson finished, before `before` when it is given. */
export async function selectFinishedLessonIds({
  before,
  client = db,
  ...learner
}: RunsOf & { before?: Date; client?: TransactionClient }) {
  const goalIds = await findCountedGoals(client, learner);
  const counted = goalIds ? sql`AND run.goal_id = ANY(${sql.param(goalIds)}::uuid[])` : sql``;

  return sql`
    SELECT (run.content_ids ->> 'lessonId')::uuid FROM learning_events AS run
    WHERE run.user_id = ${learner.userId}::uuid
      AND ${before ? sql`run.ended_at < ${before}` : sql`run.ended_at IS NOT NULL`}
      AND run.kind::text = ANY(${sql.param([...LESSON_RUN_KINDS])}::text[])
      AND run.lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND}
      ${counted}
  `;
}
