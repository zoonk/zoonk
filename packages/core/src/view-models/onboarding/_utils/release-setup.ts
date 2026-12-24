import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, and, found, jsonAt, toJson } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { after } from "next/server";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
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
  const drafts = tx.orm.public.OnboardingDraft.where({ id: draftId, userId }).with(
    (rows) => organizationId && rows.where({ organizationId }),
  );

  const draft = await drafts.first();

  if (!draft || !isJsonObject(draft.understanding)) {
    return { status: "conflict" };
  }

  const goals = await tx.orm.public.Goal.where({ userId })
    .where((goal, tools) =>
      and(jsonAt(tools, goal.details, ["onboardingId"]).eq(draftId), goal.status.neq("archived")),
    )
    .with((rows) => organizationId && rows.where({ organizationId }))
    .all();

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

  const now = new Date();
  const counts = await countUsage({ client: tx, kind: "goal", now, userId });

  const decision = evaluateUsage({
    costMicros: 0,
    counts: { ...counts, activeGoals: counts.activeGoals - goals.length },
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

  await Promise.all(
    goals.map((goal) =>
      saveMetadataInTransaction(tx, { goal, input: { status: "archived" }, userId }),
    ),
  );

  await found(
    drafts.updateAll({ understanding: toJson({ ...draft.understanding, releasedGoalIds }) }),
  );

  return decision;
}

export function invalidateReleasedSetup(userId: string) {
  // A refresh in the action response remounts the confirmed card during the edit.
  after(() =>
    revalidateCacheTags([
      getGoalsCacheTag(userId),
      getLearningProfileCacheTag(userId),
      getLearnerModelCacheTag(userId),
    ]),
  );
}
