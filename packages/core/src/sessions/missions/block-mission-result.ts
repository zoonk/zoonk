import "server-only";
import { type TransactionClient, and, executeSql, sql } from "@zoonk/db";
import { type BlockPayload, readBlockPayload } from "../block-payload";
import { type Mission } from "../missions";
import { type MissionPick } from "./catalog";

export type BlockMissionResult = NonNullable<BlockPayload["missionResult"]>;

/**
 * Read under the settlement's lock: a kept result means this block's finish already settled. A block
 * finished after midnight settles the new day's missions, which its own session doesn't hold.
 */
export async function readBlockMissionResult(
  tx: TransactionClient,
  { blockId, userId }: { blockId: string | undefined; userId: string },
): Promise<BlockMissionResult | null> {
  const block = blockId
    ? await tx.orm.public.StudySessionBlock.where((row) =>
        and(
          row.id.eq(blockId),
          row.session.some((session) => session.userId.eq(userId)),
        ),
      )
        .select("id", "payload")
        .first()
    : null;

  return block ? readBlockPayload(block).missionResult : null;
}

/** Requires the settlement transaction and lock; keeps even an empty result as proof the finish settled. */
export async function keepBlockMissionResult(
  tx: TransactionClient,
  {
    blockId,
    missions,
    newlyDone,
  }: { blockId: string | undefined; missions: Mission[]; newlyDone: readonly MissionPick[] },
): Promise<BlockMissionResult | null> {
  if (!blockId) {
    return null;
  }

  const completed = newlyDone.map((pick) => pick.kind);

  const result = { completed, story: { completed, offered: missions } };

  await executeSql(
    sql`
    UPDATE study_session_blocks
    SET payload = jsonb_set(payload, '{missionResult}', ${JSON.stringify(result)}::jsonb)
    WHERE id = ${blockId}::uuid
  `,
    tx,
  );

  return result;
}
