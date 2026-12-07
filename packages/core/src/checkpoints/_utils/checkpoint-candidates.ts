import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isSinglePick } from "../../learner/_utils/choice-items";
import { getItemAudienceFilter, getPublicItemFilter } from "../../library/items/item-field";
import {
  QUESTION_ITEM_FORMATS,
  type SessionItem,
  hasTraps,
  parseSessionItem,
} from "../../sessions/_utils/session-items";
import { type CheckpointItemCandidate } from "../checkpoint-rules";

export async function listCheckpointQuestions({
  examBlueprintId,
  publicOnly = false,
  skillIds,
  tx = prisma,
}: {
  examBlueprintId: string | null;
  /** For a read with no learner: only public material (see `getPublicItemFilter`). */
  publicOnly?: boolean;
  skillIds: readonly string[];
  tx?: TransactionClient;
}): Promise<SessionItem[]> {
  const items = await tx.item.findMany({
    orderBy: { id: "asc" },
    where: {
      AND: [
        getItemAudienceFilter({ examBlueprintId }),
        ...(publicOnly ? [getPublicItemFilter()] : []),
      ],
      format: { in: [...QUESTION_ITEM_FORMATS] },
      skillId: { in: [...skillIds] },
    },
  });

  return items
    .map((item) => parseSessionItem(item))
    .filter((item) => item !== null)
    .filter((item) => item.format !== "multipleChoice" || isSinglePick(item));
}

export async function loadCheckpointCandidates({
  examBlueprintId,
  skillIds,
  tx = prisma,
  userId,
}: {
  examBlueprintId: string | null;
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<CheckpointItemCandidate[]> {
  const items = await listCheckpointQuestions({ examBlueprintId, skillIds, tx });

  const seen = await tx.attempt.groupBy({
    by: ["itemId"],
    where: { itemId: { in: items.map((item) => item.id) }, userId },
  });

  const seenIds = new Set(seen.map((attempt) => attempt.itemId));

  return items.map((item) => ({
    hasMisconceptions: hasTraps(item),
    id: item.id,
    seen: seenIds.has(item.id),
    skillId: item.skillId,
  }));
}
