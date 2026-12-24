import "server-only";
import { and, countRows, prisma } from "@zoonk/db";
import { withItemSet } from "../../library/items/item-relations";
import { type ItemSetView } from "../../library/items/item-set-view";
import { toItemSetView } from "../../library/items/item-sets";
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
    prisma.orm.public.Item.where({ id: itemId }).with(withItemSet).first(),
    duelOver
      ? 0
      : countRows(
          prisma.orm.public.Item.where((item) =>
            and(
              item.id.in([...blockItemIds]),
              item.id.notIn(answeredItemIds),
              item.setId.eq(set.id),
            ),
          ),
        ),
  ]);

  if (row?.set?.kind !== "audio" || remaining > 0) {
    return null;
  }

  return toItemSetView({ item: row, reveal: true })?.listening?.transcript ?? null;
}
