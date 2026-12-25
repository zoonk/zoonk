import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type ItemSetView } from "../../library/items/item-set-view";
import { ITEM_SET_INCLUDE, toItemSetView } from "../../library/items/item-sets";
import { type ListeningSetView } from "../../library/listening/listening-set-view";

/** Hide the transcript until all recording questions are answered or a duel ends; return null for non-recording sets. */
export async function loadAnsweredTranscript({
  answeredItemIds,
  blockItemIds,
  duelOver,
  itemId,
  set,
}: {
  answeredItemIds: string[];
  blockItemIds: readonly string[];
  duelOver: boolean;
  itemId: string;
  set?: ItemSetView | null;
}): Promise<ListeningSetView["transcript"]> {
  if (set?.kind !== "audio") {
    return null;
  }

  const [row, remaining] = await Promise.all([
    db.query.items.findFirst({ ...ITEM_SET_INCLUDE, where: { id: itemId } }),
    duelOver
      ? 0
      : db.$count(
          tables.items,
          matching.items({
            id: { in: [...blockItemIds], notIn: [...answeredItemIds] },
            setId: set.id,
          }),
        ),
  ]);

  if (row?.set?.kind !== "audio" || remaining > 0) {
    return null;
  }

  return toItemSetView({ item: row, reveal: true })?.listening?.transcript ?? null;
}
