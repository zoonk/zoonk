import { randomUUID } from "node:crypto";
import "server-only";
import { runUnderHold } from "@zoonk/ai/provenance/hold";
import { matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { claimUsageRecordForViewer } from "./_utils/claim-usage-for-viewer";
import { getEntitlementViewer } from "./_utils/entitlement-viewer";
import { type ClaimSubject } from "./_utils/find-sponsor";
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
    const count =
      (
        await tx
          .update(tables.usageRecords)
          .set({ releasedAt: new Date() })
          .where(matching.usageRecords({ kind, releasedAt: { isNull: true }, targetId, userId }))
      ).rowCount ?? 0;

    return count ? true : unchanged(false);
  });

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
}

type MeteredRefusal = Exclude<UsageDecision, { status: "allowed" }>;

/**
 * Wrap only the uncached provider work. Saving or delivering its result can still fail later. With
 * `requestId`, the claim is that request's, so a repeat of it is `alreadyAsked` and runs nothing.
 */
type MeteredInput<T> = {
  kind: InteractiveKind;
  subject?: ClaimSubject;
  run: () => Promise<T>;
  hasResult?: (value: T) => boolean;
};

export function runMetered<T>(
  input: MeteredInput<T> & { requestId: string },
): Promise<{ status: "ready"; value: T } | MeteredRefusal | { status: "alreadyAsked" }>;

export function runMetered<T>(
  input: MeteredInput<T>,
): Promise<{ status: "ready"; value: T } | MeteredRefusal>;

export async function runMetered<T>({
  kind,
  requestId,
  run,
  hasResult,
  subject,
}: MeteredInput<T> & { requestId?: string }): Promise<
  { status: "ready"; value: T } | MeteredRefusal | { status: "alreadyAsked" }
> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const { userId } = viewer;
  const targetId = requestId ?? randomUUID();

  const { decision, recorded } = await claimUsageRecordForViewer({
    generated: false,
    kind,
    now: new Date(),
    subject,
    targetId,
    viewer,
  });

  if (decision.status !== "allowed") {
    return decision;
  }

  if (!recorded) {
    return { status: "alreadyAsked" };
  }

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
  const outcome = await safeAsync(() => runUnderHold(decision.holdId, run));

  if (outcome.error || (hasResult && !hasResult(outcome.data))) {
    await releaseAttempt({ kind, targetId, userId });
  }

  if (outcome.error) {
    throw outcome.error;
  }

  return { status: "ready", value: outcome.data };
}
