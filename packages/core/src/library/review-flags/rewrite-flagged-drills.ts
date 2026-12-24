import "server-only";
import {
  STATUTE_DRILL_OPTION_COUNT,
  type StatuteDrill,
} from "@zoonk/ai/tasks/items/statute-drills";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { type KeyCheckedItem } from "../items/check-item-keys";
import { checkItem } from "../items/item-checks";
import { toStoredItem } from "../items/item-content";
import { repairItem } from "../items/item-repairs";
import { lockItems } from "../items/lock-items";
import { reconcileItemReviewFlags } from "../sources/content-review-flags";
import { type FlaggedDrillGroup, recordFailedDrillRewrites } from "./flagged-content";

/** Internal workflow bridge: the drills must come from the flagged group the sweep listed. */
export async function replaceFlaggedDrills({
  drills,
  group,
  provenance,
}: {
  drills: readonly KeyCheckedItem<StatuteDrill>[];
  group: FlaggedDrillGroup;
  provenance: LibraryProvenance;
}): Promise<number> {
  const pairs = group.itemIds.flatMap((itemId, index) => {
    const drill = drills.filter((candidate) => candidate.format === group.format)[index];

    if (!drill) {
      return [];
    }

    const { reference: _reference, ...written } = drill;

    const item = repairItem({
      item: written,
      language: group.language,
      optionCount: STATUTE_DRILL_OPTION_COUNT,
    });

    const problems = checkItem({
      expectedFormat: group.format,
      item,
      language: group.language,
      optionCount: STATUTE_DRILL_OPTION_COUNT,
    });

    return problems.length === 0 ? [{ item, itemId }] : [];
  });

  await db.transaction(async (tx) => {
    await lockItems(
      tx,
      pairs.map(({ itemId }) => itemId),
    );

    await Promise.all(
      pairs.map(({ item, itemId }, index) =>
        tx
          .update(tables.items)
          .set({
            ...toStoredItem(item, { citesSource: true }),
            ...toProvenanceData({ ...provenance, runId: `${provenance.runId}:${index}` }),
            discrimination: null,
            sourceCitation: group.citation,
            sourceHash: group.sourceHash,
          })
          .where(eq(tables.items.id, itemId))
          .returning({ id: tables.items.id })
          .then(foundRow),
      ),
    );

    await recordFailedDrillRewrites({
      itemIds: group.itemIds.filter((id) => !pairs.some((pair) => pair.itemId === id)),
      preparedAt: group.preparedAt,
      tx,
    });

    await reconcileItemReviewFlags(tx, {
      itemIds: pairs.map(({ itemId }) => itemId),
      source: { contentHash: group.sourceHash, sourceId: group.sourceId },
    });
  });

  return pairs.length;
}
