import "server-only";
import { type TransactionClient, matching, sql, tables } from "@zoonk/db";
import { loadSavedPlan } from "../../learner/facts/saved-plan";
import { listCloserChanges } from "./closer-changes";
import { loadStartedItems } from "./load-path-inputs";
import { loadPathItems } from "./path-items";
import { hasSavedPath } from "./path-key";

/**
 * A call the learner opened and never began holds the unit it was opened for, so once its stop is
 * about another one, its next start opens it again.
 */
export async function closeMovedCalls(
  tx: TransactionClient,
  { goalId }: { goalId: string },
): Promise<void> {
  await tx.execute(sql`
    UPDATE study_session_blocks AS block SET status = 'skipped', updated_at = now()
    FROM study_sessions AS session, plan_items AS item
    WHERE session.id = block.session_id AND session.goal_id = ${goalId}::uuid
      AND block.kind = 'checkpoint' AND block.status = 'active' AND block.started_at IS NULL
      AND item.kind = 'checkpoint' AND item.id::text = block.payload ->> 'planItemId'
      AND item.chapter_id::text <> block.payload #>> '{checkpoint,unitCall,chapterId}'
  `);
}

/** Call in the write that skipped lessons or found them known. */
export async function settleClosers(
  tx: TransactionClient,
  { goalId }: { goalId: string },
): Promise<void> {
  const saved = await loadSavedPlan(goalId, tx);

  if (!saved || !hasSavedPath(saved.inputsKey)) {
    return;
  }

  const items = (await loadPathItems({ client: tx, goalId, saved })) ?? [];
  const startedItemIds = new Set((await loadStartedItems(tx, goalId)).keys());
  const { knownIds, moved, spentIds } = listCloserChanges({ items, startedItemIds });

  if (spentIds.length > 0) {
    await tx.delete(tables.planItems).where(matching.planItems({ id: { in: spentIds } }));
  }

  if (knownIds.length > 0) {
    await tx
      .update(tables.planItems)
      .set({ status: "testedOut" })
      .where(matching.planItems({ id: { in: knownIds }, status: "todo" }));
  }

  if (moved.length > 0) {
    await tx.execute(sql`
      UPDATE plan_items AS item SET chapter_id = value.unit_id, updated_at = now()
      FROM unnest(
        ${sql.param(moved.map(({ id }) => id))}::uuid[],
        ${sql.param(moved.map(({ unitId }) => unitId))}::uuid[]
      ) AS value(id, unit_id)
      WHERE item.id = value.id
    `);

    await closeMovedCalls(tx, { goalId });
  }
}
