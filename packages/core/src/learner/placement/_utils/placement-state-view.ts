import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { ITEM_IMAGE_INCLUDE } from "../../../library/items/item-image";
import { type PlacementStatus } from "../placement-contract";
import {
  type PlacementQuestionView,
  parsePlacementItem,
  toPlacementQuestionView,
} from "./placement-items";

export async function loadQuestion({
  itemId,
  sortsOptions,
  tx,
}: {
  itemId: string | undefined;
  sortsOptions: boolean;
  tx: TransactionClient;
}): Promise<PlacementQuestionView | null> {
  if (!itemId) {
    return null;
  }

  const item = await tx.item.findUnique({ include: ITEM_IMAGE_INCLUDE, where: { id: itemId } });
  const parsed = item ? parsePlacementItem(item) : null;

  return parsed ? toPlacementQuestionView({ item: parsed, sortsOptions }) : null;
}

export function getStatus({
  buildFailed,
  complete,
  hasEvidence,
  hasNext,
  hasSkills,
  sittingClosed,
  tested,
  waitsForQuestions,
}: {
  buildFailed: boolean;
  complete: boolean;
  /** Any answer on the plan's skills, placement's or not. */
  hasEvidence: boolean;
  hasNext: boolean;
  hasSkills: boolean;
  /** An exam goal's Focus test has no sitting open with questions left. */
  sittingClosed: boolean;
  /** An exam goal's Focus test has nothing to ask outside a sitting, which isn't "unavailable". */
  tested: boolean;
  waitsForQuestions: boolean;
}): PlacementStatus {
  if (!hasSkills) {
    return buildFailed ? "failed" : "preparing";
  }

  if (hasNext) {
    return "asking";
  }

  if (complete || sittingClosed) {
    return "done";
  }

  if (waitsForQuestions) {
    return "waitingForQuestions";
  }

  return hasEvidence || tested ? "done" : "unavailable";
}
