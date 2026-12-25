import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { getItemAudienceFilter } from "../../../library/items/item-field";
import { type QuestionBank } from "../../../library/items/question-bank";
import { PLACEMENT_ITEM_FORMATS, isPlacementItem } from "./placement-items";

export async function loadPlacementItems({
  bank,
  examBlueprintId,
  skillIds,
  userId,
  tx = db,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  skillIds: string[];
  userId?: string;
  tx?: TransactionClient;
}) {
  const items = await tx.query.items.findMany({
    columns: { content: true, difficulty: true, format: true, id: true, skillId: true },
    orderBy: { id: "asc" },
    where: {
      format: { in: [...PLACEMENT_ITEM_FORMATS] },
      skillId: { in: [...skillIds] },
      ...(userId && { skill: libraryRowsVisibleTo(userId) }),
      ...getItemAudienceFilter({ bank, examBlueprintId }),
    },
  });

  return items.filter((item) => isPlacementItem(item));
}
