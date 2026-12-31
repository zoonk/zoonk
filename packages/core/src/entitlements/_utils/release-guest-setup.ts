import "server-only";
import { type Goal, type TransactionClient, sql } from "@zoonk/db";
import { GUEST_START_OVERS } from "../limits";

/**
 * A guest who starts over while their goal is still being set up gets its place back, and the one
 * lesson written for it, so they can begin again without an account. It leaves their own day's spend
 * too, and stays in the day all guests share (`guest_spend_micros`). Only the first
 * `GUEST_START_OVERS` do. Runs in the write that archives the goal, under the learner's lock, so a
 * request sent twice gives one place back.
 */
export async function releaseGuestSetup(
  tx: TransactionClient,
  {
    after,
    before,
    userId,
  }: {
    after: Pick<Goal, "status">;
    before: Pick<Goal, "id" | "planRevealedAt" | "status">;
    userId: string;
  },
): Promise<void> {
  if (before.planRevealedAt || before.status === "archived" || after.status !== "archived") {
    return;
  }

  const { rows } = await tx.execute<{ id: string }>(sql`
    UPDATE usage_records AS usage SET cost_micros = 0, released_at = NOW(), target_id = usage.id
    WHERE usage.user_id = ${userId}::uuid AND usage.kind = 'goal'
      AND usage.target_id = ${before.id}::uuid
      AND usage.released_at IS NULL AND usage.sponsor_organization_id IS NULL
      AND EXISTS (SELECT 1 FROM users WHERE id = usage.user_id AND is_anonymous)
      AND (
        SELECT count(*) FROM usage_records AS released
        WHERE released.user_id = usage.user_id AND released.kind = 'goal'
          AND released.released_at IS NOT NULL
      ) < ${GUEST_START_OVERS}
    RETURNING usage.id
  `);

  if (rows.length === 0) {
    return;
  }

  // A lesson they played stays one of their five; one they never opened is no longer theirs.
  await tx.execute(sql`
    UPDATE usage_records
    SET cost_micros = 0, generated = false,
      released_at = CASE WHEN counted_at IS NULL THEN NOW() ELSE released_at END,
      target_id = CASE WHEN counted_at IS NULL THEN id ELSE target_id END
    WHERE user_id = ${userId}::uuid AND kind = 'lesson_start' AND generated
      AND released_at IS NULL AND sponsor_organization_id IS NULL
  `);
}
