import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { after } from "next/server";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
} from "../../../cache/tags";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { evaluateUsage } from "../../../entitlements/_utils/evaluate-usage";
import { countUsage } from "../../../entitlements/_utils/usage-counts";
import { type UsageDecision } from "../../../entitlements/contract";
import { saveMetadataInTransaction } from "../../../goals/_utils/goal-metadata";

export async function releaseInWrite(
  tx: TransactionClient,
  { userId, tier, organizationId }: EntitlementViewer,
  { draftId, goalIds }: { draftId: string; goalIds: string[] },
  operation: "release" | "rewrite",
): Promise<UsageDecision | { status: "conflict" } | { status: "replayed" }> {
  const owned = { ...(organizationId && { organizationId }), userId };

  const draft = await tx.query.onboardingDrafts.findFirst({ where: { ...owned, id: draftId } });

  if (!draft || !isJsonObject(draft.understanding)) {
    return { status: "conflict" };
  }

  const goals = await tx.query.goals.findMany({
    where: {
      ...owned,
      RAW: (row) => jsonAt(row.details, ["onboardingId"]).eq(draftId),
      status: { ne: "archived" },
    },
  });

  // A lost response can be replayed only for the whole set released from this version of the card.
  const releasedGoalIds = goalIds.toSorted();

  if (goals.length === 0) {
    const replay = isDeepStrictEqual(draft.understanding.releasedGoalIds, releasedGoalIds);

    if (!replay) {
      return { status: "conflict" };
    }

    if (operation === "release") {
      return { status: "replayed" };
    }
  }

  if (
    (goals.length > 0 && goals.length !== goalIds.length) ||
    goals.some(
      (goal) => goal.planRevealedAt || goal.status !== "active" || !goalIds.includes(goal.id),
    )
  ) {
    return { status: "conflict" };
  }

  // One at a time, since each gives a guest's place back before the next is counted.
  for (const goal of goals) {
    // oxlint-disable-next-line no-await-in-loop -- One connection archives each goal in turn.
    await saveMetadataInTransaction(tx, { goal, input: { status: "archived" }, userId });
  }

  // Counted without the goals just archived; a refusal rolls them back.
  const now = new Date();

  const decision = evaluateUsage({
    costMicros: 0,
    counts: await countUsage({ client: tx, kind: "goal", now, userId }),
    generated: false,
    kind: "goal",
    now,
    tier,
  });

  if (decision.status !== "allowed") {
    return decision;
  }

  if (goals.length === 0) {
    return { status: "replayed" };
  }

  foundRow(
    await tx
      .update(tables.onboardingDrafts)
      .set({ understanding: { ...draft.understanding, releasedGoalIds } })
      .where(matching.onboardingDrafts({ ...owned, id: draftId }))
      .returning({ id: tables.onboardingDrafts.id }),
  );

  return decision;
}

export function invalidateReleasedSetup(userId: string) {
  // A refresh in the action response remounts the confirmed card during the edit.
  after(() =>
    revalidateCacheTags([
      getAllowanceCacheTag(userId),
      getGoalsCacheTag(userId),
      getLearningProfileCacheTag(userId),
      getLearnerModelCacheTag(userId),
    ]),
  );
}
