import "server-only";
import { type TransactionClient, and, prisma } from "@zoonk/db";
import { isSinglePick } from "../../learner/_utils/choice-items";
import { getItemAudienceFilter, getPublicItemFilter } from "../../library/items/item-field";
import { type QuestionBank } from "../../library/items/question-bank";
import {
  QUESTION_ITEM_FORMATS,
  type SessionItem,
  hasTraps,
  parseSessionItem,
} from "../../sessions/_utils/session-items";
import { type CheckpointItemCandidate } from "../checkpoint-rules";

async function listCheckpointQuestions({
  bank,
  examBlueprintId,
  publicOnly = false,
  skillIds,
  tx = prisma,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  /** For a read with no learner: only public material (see `getPublicItemFilter`). */
  publicOnly?: boolean;
  skillIds: readonly string[];
  tx?: TransactionClient;
}): Promise<SessionItem[]> {
  const items = await tx.orm.public.Item.where(getItemAudienceFilter({ bank, examBlueprintId }))
    .with((query) => publicOnly && query.where(getPublicItemFilter()))
    .where((item) =>
      and(item.format.in([...QUESTION_ITEM_FORMATS]), item.skillId.in([...skillIds])),
    )
    .orderBy((item) => item.id.asc())
    .all();

  return items
    .map((item) => parseSessionItem(item))
    .filter((item) => item !== null)
    .filter((item) => item.format !== "multipleChoice" || isSinglePick(item));
}

export async function loadCheckpointCandidates({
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
  userId: string;
}): Promise<CheckpointItemCandidate[]> {
  const items = await listCheckpointQuestions({ bank, examBlueprintId, skillIds, tx });

  const seen = await tx.orm.public.Attempt.where({ userId })
    .where((attempt) => attempt.itemId.in(items.map((item) => item.id)))
    .select("itemId")
    .distinct("itemId")
    .all();

  const seenIds = new Set(seen.map((attempt) => attempt.itemId));

  return items.map((item) => ({
    hasMisconceptions: hasTraps(item),
    id: item.id,
    seen: seenIds.has(item.id),
    skillId: item.skillId,
  }));
}
