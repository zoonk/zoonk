import { isStillAsked } from "../../library/items/item-image";
import { type BlockPayload, getBlockItemIds } from "../block-payload";
import { lessonQuestionItem } from "./lesson-question";
import { type SessionItem, parseSessionItem } from "./session-items";
import { wordBoardItem } from "./word-board";

export function readBlockItems({
  answered,
  payload,
  rows,
}: {
  answered: ReadonlyMap<string, unknown>;
  payload: BlockPayload;
  rows: readonly Parameters<typeof parseSessionItem>[0][];
}): SessionItem[] {
  const itemIds = new Set(getBlockItemIds(payload));

  const bank = rows
    .filter((row) => itemIds.has(row.id))
    .map((row) => parseSessionItem(row))
    .filter((item) => item !== null)
    .filter((item) => isStillAsked({ answered: answered.has(item.id), item }));

  return [
    ...bank,
    ...(payload.wordBoard ? [wordBoardItem(payload.wordBoard)] : []),
    ...(payload.lessonQuestions ?? []).map((question) => lessonQuestionItem(question)),
  ];
}
