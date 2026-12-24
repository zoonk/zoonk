import "server-only";
import { type TransactionClient, and, countRows, prisma } from "@zoonk/db";
import { isSinglePick } from "../../learner/_utils/choice-items";
import { listItemSetsForSkills } from "../../library/items/item-sets";
import { type QuestionBank } from "../../library/items/question-bank";
import { type SessionItem, parseSessionItem } from "../../sessions/_utils/session-items";
import { type RecordingSet, pickWholeRecordingSets } from "../checkpoint-minutes";

function isDuelQuestion(item: SessionItem): boolean {
  if (item.format === "multipleChoice") {
    return isSinglePick(item);
  }

  return item.format === "trueFalse" || item.format === "numeric" || item.format === "typed";
}

/** Unheard recordings first, then least recently heard; null userId uses creation order without reading answers. */
async function listRecordingSets({
  bank,
  examBlueprintId,
  skillIds,
  tx = prisma,
  userId,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string | null;
}): Promise<RecordingSet[]> {
  const sets = await listItemSetsForSkills({ bank, examBlueprintId, skillIds, tx, userId });
  const recordings = sets.filter((set) => set.kind === "audio");

  const rows = await tx.orm.public.Item.where((row) =>
    row.id.in(recordings.flatMap((set) => set.items.map((item) => item.id))),
  ).all();

  const askable = new Set(
    rows.flatMap((row) => {
      const item = parseSessionItem(row);
      return item && isDuelQuestion(item) ? [item.id] : [];
    }),
  );

  return recordings.map((set) => ({
    itemIds: set.items.map((item) => item.id),
    skillIds: set.skillIds,
    whole: set.items.every((item) => askable.has(item.id)),
  }));
}

/** Returns no items until whole voiced recordings can make a boss. */
export async function loadBossRecordingItems({
  bank,
  examBlueprintId,
  skillIds,
  tx,
  userId,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<string[]> {
  return pickWholeRecordingSets(
    await listRecordingSets({ bank, examBlueprintId, skillIds, tx, userId }),
  );
}

export function countBlockRecordings(itemIds: readonly string[]): Promise<number> {
  return countRows(
    prisma.orm.public.ItemSet.where((row) =>
      and(
        row.items.some((entry) => entry.id.in([...itemIds])),
        row.kind.eq("audio"),
      ),
    ),
  );
}
