import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { getCheckpointQuestionCount } from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { ITEM_IMAGE_INCLUDE, isStillAsked } from "../../library/items/item-image";
import { itemsReadableBy } from "../../library/items/question-bank";
import { parseSessionItem } from "./session-items";

/** Includes previously answered ids; removed bank content cannot hold a block open forever. */
export async function countAskableQuestions({
  db: client = db,
  answeredItemIds = [],
  itemIds,
  userId,
}: {
  db?: TransactionClient;
  answeredItemIds?: Iterable<string>;
  itemIds: readonly string[];
  userId: string;
}): Promise<number> {
  const rows = await client.query.items.findMany({
    columns: { content: true, format: true, id: true, language: true, skillId: true },
    where: { ...itemsReadableBy(userId), id: { in: [...itemIds] } },
    with: { ...ITEM_IMAGE_INCLUDE.with },
  });

  return getCheckpointQuestionCount({
    answeredItemIds,
    askableItemIds: rows
      .map((row) => parseSessionItem(row))
      .filter((item) => item !== null)
      .filter((item) => isStillAsked({ answered: false, item }))
      .map((item) => item.id),
  });
}
