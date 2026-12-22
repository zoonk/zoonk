import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getCheckpointQuestionCount } from "../../checkpoints/_utils/checkpoint-answer-evidence";
import { ITEM_IMAGE_INCLUDE, isStillAsked } from "../../library/items/item-image";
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
  const rows = await db.item.findMany({
    select: {
      ...ITEM_IMAGE_INCLUDE,
      content: true,
      format: true,
      id: true,
      language: true,
      skillId: true,
    },
    where: { ...itemsReadableBy(userId), id: { in: [...itemIds] } },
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
