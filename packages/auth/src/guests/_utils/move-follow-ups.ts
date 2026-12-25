import { sql, tables } from "@zoonk/db";
import { type GuestLinkContext, movedColumns } from "./move-rows";

/**
 * Runs after every other move, since it keeps only work whose target is now the account's: a map
 * request merged into the account's own, a profile fact the account's answer replaced and the
 * guest's subscriptions stay behind. Each moved ask, or the account's ask of the same work, is
 * asked again, so a run that read the state before the link can't end it. A rebuild the guest's
 * allowance refused is owed again, so the account the guest made for it gets its new plan.
 *
 * Returns whether the account now owes work.
 */
export async function moveFollowUps({
  guestUserId,
  transaction,
  userId,
}: GuestLinkContext): Promise<boolean> {
  const columns = movedColumns({
    table: tables.followUps,
    userId,
    values: {
      failed_at: sql`CASE WHEN owed_again THEN NULL ELSE failed_at END`,
      input: sql`CASE
        WHEN kind = 'write_second_take' THEN jsonb_set(input, '{userId}', to_jsonb(${userId}::text))
        WHEN owed_again THEN input - 'refused'
        ELSE input
      END`,
      revision: sql`revision + 1`,
    },
  });

  const moved = (
    await transaction.execute<{ owed: boolean }>(sql`
    WITH guest_rows AS (
      DELETE FROM follow_ups
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    , moving AS (
      SELECT *, kind = 'rebuild_goal_curriculum' AND input ? 'refused' AS owed_again
      FROM guest_rows
    )
    INSERT INTO follow_ups (${columns.names})
    SELECT ${columns.values}
    FROM moving AS owed
    WHERE kind NOT IN ('end_web_plus_beside_store', 'ask_to_cancel_second_store_plus')
      AND (kind <> 'make_mind_map' OR EXISTS (
        SELECT 1 FROM learner_mind_maps
        WHERE id = (owed.input->>'learnerMapId')::uuid AND user_id = ${userId}::uuid
      ))
      AND (kind <> 'check_fact_sensitivity' OR EXISTS (
        SELECT 1 FROM memory_facts WHERE id = (owed.input->>'factId')::uuid
      ))
    ORDER BY kind, key
    ON CONFLICT (user_id, kind, key) DO UPDATE SET
      input = CASE WHEN follow_ups.failed_at IS NULL THEN follow_ups.input ELSE EXCLUDED.input END,
      requested_at = LEAST(follow_ups.requested_at, EXCLUDED.requested_at),
      failed_at = NULL,
      revision = follow_ups.revision + 1
    WHERE EXCLUDED.failed_at IS NULL
    RETURNING follow_ups.failed_at IS NULL AS owed
  `)
  ).rows;

  return moved.some((row) => row.owed);
}
