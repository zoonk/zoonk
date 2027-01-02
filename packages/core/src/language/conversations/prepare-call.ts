import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { claimUsageInTransaction } from "../../entitlements/_utils/claim-usage-in-transaction";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { findSituationLimit } from "../../entitlements/_utils/situation-limit";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { type UsageDecision } from "../../entitlements/contract";
import { getExamPrepAccess } from "../../entitlements/limits";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { areLiveCallsAvailable } from "../../live-calls/_utils/live-call-providers";
import { findCallStartLimit } from "../exam-speaking/_utils/exam-speaking-setup";
import { getSpeakingLevel } from "./_utils/conversation-goal";
import { personalGoal } from "./_utils/practice-source";
import { resolveCallPage } from "./_utils/resolve-call-page";
import { scopeCall } from "./_utils/site-call";
import { type CallPage, type CallPreparation } from "./call-page-contract";
import { type PreparingCall } from "./call-writing-contract";

type Refusal =
  | Exclude<UsageDecision, { status: "allowed" }>
  | { status: "callsPaused" | "plusRequired" | "notFound" };

type Preparation = PreparingCall | Refusal | { status: "ready"; page: CallPage };

async function saveSituation({
  input,
  viewer,
}: {
  input: CallPreparation;
  viewer: EntitlementViewer;
}): Promise<Refusal | null> {
  const { goalId, scenarioId, situation } = input;
  const { userId } = viewer;

  if (!goalId || !scenarioId || !situation) {
    return { status: "notFound" };
  }

  const goal = await personalGoal({ goalId, userId });

  if (!goal) {
    return { status: "notFound" };
  }

  const level = await getSpeakingLevel({ goal, targetLanguage: goal.targetLanguage, userId });

  const result = await writeLearnerChange<null, Refusal | null>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });
    const key = { goalId, scenarioId, userId };

    const existing = await transaction.query.learnerCallScenarios.findFirst({ where: { ...key } });

    if (existing) {
      return unchanged(existing.situation === situation ? null : { status: "notFound" as const });
    }

    const now = new Date();
    const limit = await findSituationLimit({ now, transaction, viewer });

    if (limit) {
      return unchanged({ limit, status: "limitReached" as const });
    }

    const draft = foundRow(
      await transaction
        .insert(tables.learnerCallScenarios)
        .values({ ...key, level, situation, targetRegion: goal.targetRegion })
        .returning(),
    );

    const { decision } = await claimUsageInTransaction({
      generated: true,
      kind: "conversation",
      now,
      subject: { goalId },
      targetId: draft.id,
      transaction,
      viewer,
    });

    return decision.status === "allowed" ? null : unchanged(decision);
  });

  if (!result) {
    revalidateCacheTags([getAllowanceCacheTag(userId), getLearnerModelCacheTag(userId)]);
  }

  return result;
}

export async function prepareCall(source: CallPreparation): Promise<Preparation> {
  const viewer = await getEntitlementViewer({ goalId: source.goalId });

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const input = await scopeCall({
    organizationId: viewer.organizationId,
    source,
    userId: viewer.userId,
  });

  if (!input || (input.kind === "personal" && !input.scenarioId)) {
    return { status: "notFound" };
  }

  if (!areLiveCallsAvailable()) {
    return { status: "callsPaused" };
  }

  // New situations claim their budget in saveSituation. A retry can rejoin that work at the limit.
  const limit =
    input.kind === "personal" && !viewer.isGuest
      ? null
      : await findCallStartLimit({ subject: { goalId: input.goalId }, viewer });

  if (limit) {
    return { limit, status: "limitReached" };
  }

  if (viewer.isGuest) {
    return { status: "signUpRequired" };
  }

  if (
    (input.kind === "examSpeaking" && !getExamPrepAccess(viewer.tier).includesMockExams) ||
    (input.kind === "checkpoint" && viewer.tier !== "plus")
  ) {
    return { status: "plusRequired" };
  }

  if (input.situation !== undefined) {
    if (input.kind !== "personal") {
      return { status: "notFound" };
    }

    const refused = await saveSituation({ input, viewer });

    if (refused) {
      return refused;
    }
  }

  const found = await resolveCallPage({ source: input, userId: viewer.userId });

  if (!found) {
    return { status: "notFound" };
  }

  if (found.page.plusRequired) {
    return { status: "plusRequired" };
  }

  if (found.writing) {
    return { status: "preparing", writing: found.writing };
  }

  return { page: found.page, status: "ready" };
}
