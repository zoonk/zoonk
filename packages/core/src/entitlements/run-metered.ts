import "server-only";
import { randomUUID } from "node:crypto";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { claimUsageForViewer } from "./_utils/claim-usage-for-viewer";
import { getEntitlementViewer } from "./_utils/entitlement-viewer";
import { type UsageDecision } from "./contract";

type InteractiveKind = "assist" | "tutorMessage";

async function releaseAttempt({
  kind,
  targetId,
  userId,
}: {
  kind: InteractiveKind;
  targetId: string;
  userId: string;
}) {
  await writeLearnerChange({ userId }, async (tx) => {
    const { count } = await tx.usageRecord.updateMany({
      data: { releasedAt: new Date() },
      where: { kind, releasedAt: null, targetId, userId },
    });

    return count ? true : unchanged(false);
  });

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
}

/** Wrap only the uncached provider work. Saving or delivering its result can still fail later. */
export async function runMetered<T>({
  kind,
  run,
  hasResult,
}: {
  kind: InteractiveKind;
  run: () => Promise<T>;
  hasResult?: (value: T) => boolean;
}): Promise<{ status: "ready"; value: T } | Exclude<UsageDecision, { status: "allowed" }>> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const { userId } = viewer;
  const targetId = randomUUID();

  const decision = await claimUsageForViewer({
    generated: false,
    kind,
    now: new Date(),
    targetId,
    viewer,
  });

  if (decision.status !== "allowed") {
    return decision;
  }

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
  const outcome = await safeAsync(run);

  if (outcome.error || (hasResult && !hasResult(outcome.data))) {
    await releaseAttempt({ kind, targetId, userId });
  }

  if (outcome.error) {
    throw outcome.error;
  }

  return { status: "ready", value: outcome.data };
}
