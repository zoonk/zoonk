import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getCheckpointQuestionCount } from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { isStillAsked } from "../../library/items/item-image";
import { withItemImage } from "../../library/items/item-relations";
import { itemsReadableBy } from "../../library/items/question-bank";
import { parseSessionItem } from "./session-items";

/** Includes previously answered ids; removed bank content cannot hold a block open forever. */
export async function countAskableQuestions({
  db = prisma,
  answeredItemIds = [],
  itemIds,
  userId,
}: {
  db?: TransactionClient;
  answeredItemIds?: Iterable<string>;
  itemIds: readonly string[];
  userId: string;
}): Promise<number> {
  const rows = await db.orm.public.Item.where(itemsReadableBy(userId))
    .where((item) => item.id.in([...itemIds]))
    .with(withItemImage)
    .all();

  return getCheckpointQuestionCount({
    answeredItemIds,
    askableItemIds: rows
      .map((row) => parseSessionItem(row))
      .filter((item) => item !== null)
      .filter((item) => isStillAsked({ answered: false, item }))
      .map((item) => item.id),
  });
}
