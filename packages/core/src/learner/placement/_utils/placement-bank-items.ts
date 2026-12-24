import "server-only";
import { type TransactionClient, and, prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { getItemAudienceFilter } from "../../../library/items/item-field";
import { type QuestionBank } from "../../../library/items/question-bank";
import { PLACEMENT_ITEM_FORMATS, isPlacementItem } from "./placement-items";

export async function loadPlacementItems({
  bank,
  examBlueprintId,
  skillIds,
  userId,
  tx = prisma,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  skillIds: string[];
  userId?: string;
  tx?: TransactionClient;
}) {
  const items = await tx.orm.public.Item.where(getItemAudienceFilter({ bank, examBlueprintId }))
    .where((item) => and(item.format.in([...PLACEMENT_ITEM_FORMATS]), item.skillId.in(skillIds)))
    .with((query) => userId && query.where((item) => item.skill.some(libraryRowsVisibleTo(userId))))
    .orderBy((item) => item.id.asc())
    .select("content", "difficulty", "format", "id", "skillId")
    .all();

  return items.filter((item) => isPlacementItem(item));
}
