import "server-only";
import { type TransactionClient, db, matching, sql, tables } from "@zoonk/db";
import { getOutlineStaleBefore } from "./_utils/lessons-asked";

/** `askedAt` tells this ask from a later one, so an earlier run ending never clears a new ask. */
export type SkillOutlineAskRef = { askedAt: number; goalId: string; skillId: string };

export async function hasFreshSkillOutlineAsk({
  goalId,
  skillId,
}: {
  goalId: string;
  skillId: string;
}): Promise<boolean> {
  const asks = await db.$count(
    tables.skillOutlineAsks,
    matching.skillOutlineAsks({
      askedAt: { gt: getOutlineStaleBefore(new Date()) },
      goalId,
      skillId,
    }),
  );

  return asks > 0;
}

/** Null while another fresh ask for the topic is still being written, so only one request starts the run. */
export async function takeSkillOutlineAsk({
  db: client,
  goalId,
  now,
  skillId,
}: {
  db: TransactionClient;
  goalId: string;
  now: Date;
  skillId: string;
}): Promise<SkillOutlineAskRef | null> {
  const { rows: taken } = await client.execute<Record<string, unknown>>(sql`
    INSERT INTO skill_outline_asks (goal_id, skill_id, asked_at)
    VALUES (${goalId}::uuid, ${skillId}::uuid, ${now})
    ON CONFLICT (goal_id, skill_id) DO UPDATE SET asked_at = EXCLUDED.asked_at
    WHERE skill_outline_asks.asked_at <= ${getOutlineStaleBefore(now)}
    RETURNING 1
  `);

  return taken.length > 0 ? { askedAt: now.getTime(), goalId, skillId } : null;
}

/** The outline run the ask started ended, written or not, or never started. */
export async function endSkillOutlineAsk({ askedAt, goalId, skillId }: SkillOutlineAskRef) {
  await db
    .delete(tables.skillOutlineAsks)
    .where(matching.skillOutlineAsks({ askedAt: { eq: new Date(askedAt) }, goalId, skillId }));
}
