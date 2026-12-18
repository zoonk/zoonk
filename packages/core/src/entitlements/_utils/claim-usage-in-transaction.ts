import { randomUUID } from "node:crypto";
import { type TransactionClient, type UsageKind, type UsageRecord } from "@zoonk/db";
import { type UsageDecision } from "../contract";
import { getEstimatedCostMicros } from "../limits";
import { type EntitlementViewer } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import { claimGuestSpend } from "./guest-spend-budget";
import { countUsage } from "./usage-counts";

type UsageClaim = { decision: UsageDecision; recorded: boolean; recordId?: string };

async function findRefusedLessonReplay({
  decision,
  lessonId,
  transaction,
  userId,
}: {
  decision: UsageDecision;
  lessonId: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<Date | null> {
  if (decision.status !== "limitReached" || decision.limit.resource !== "lessonStart") {
    return null;
  }

  const [event] = await transaction.$queryRaw<{ startedAt: Date }[]>`
    SELECT started_at AS "startedAt" FROM learning_events
    WHERE user_id = ${userId}::uuid AND kind = 'lesson'
      AND content_ids @> jsonb_build_object('lessonId', ${lessonId}::text)
    ORDER BY started_at ASC LIMIT 1
  `;

  return event?.startedAt ?? null;
}

async function reuseClaim({
  existing,
  preparing,
  transaction,
  viewer,
  now,
}: {
  existing: UsageRecord;
  preparing: boolean;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
  now: Date;
}): Promise<UsageClaim> {
  const { kind, targetId } = existing;

  if (kind !== "lessonStart" || preparing || existing.countedAt !== null) {
    return { decision: { status: "allowed" }, recordId: existing.id, recorded: false };
  }

  const decision =
    viewer.tier === "free"
      ? evaluateUsage({
          costMicros: 0,
          counts: await countUsage({ client: transaction, kind, now, userId: viewer.userId }),
          generated: false,
          kind,
          now,
          tier: viewer.tier,
        })
      : { status: "allowed" as const };

  const replayedAt = await findRefusedLessonReplay({
    decision,
    lessonId: targetId,
    transaction,
    userId: viewer.userId,
  });

  if (decision.status !== "allowed" && !replayedAt) {
    return { decision, recorded: false };
  }

  await transaction.usageRecord.update({
    data: { countedAt: replayedAt ?? now },
    where: { id: existing.id },
  });

  return { decision: { status: "allowed" }, recordId: existing.id, recorded: true };
}

/** Retrying a partial answer spends again but does not use a second tutor message. */
function retriesPaidMessage(existing: UsageRecord | null, revision?: number) {
  return (
    existing?.kind === "tutorMessage" &&
    revision !== undefined &&
    revision > 1 &&
    revision !== existing.tutorRevision
  );
}

export async function claimUsageInTransaction({
  continuing = false,
  spendOnly = false,
  costMicros: reservedCost,
  expiresAt,
  tutorRevision,
  generated,
  preparing = false,
  kind,
  now,
  seconds,
  targetId,
  transaction,
  viewer,
}: {
  /** Continues a start the limits already admitted, so only its use is recorded. */
  continuing?: boolean;
  spendOnly?: boolean;
  costMicros?: number;
  expiresAt?: Date;
  tutorRevision?: number;
  generated: boolean;
  preparing?: boolean;
  kind: UsageKind;
  now: Date;
  seconds?: number;
  targetId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<UsageClaim> {
  const existing = await transaction.usageRecord.findUnique({
    where: { userUsageTarget: { kind, targetId, userId: viewer.userId } },
  });

  const retry = retriesPaidMessage(existing, tutorRevision);

  if (existing && !retry) {
    return reuseClaim({ existing, now, preparing, transaction, viewer });
  }

  const costMicros = reservedCost ?? getEstimatedCostMicros({ generated, kind, seconds });

  const decision: UsageDecision = continuing
    ? { status: "allowed" }
    : evaluateUsage({
        costMicros,
        counts: await countUsage({ client: transaction, kind, now, userId: viewer.userId }),
        generated,
        kind,
        now,
        preparing,
        required: retry ? 0 : 1,
        spendOnly,
        tier: viewer.tier,
      });

  if (decision.status !== "allowed") {
    return { decision, recorded: false };
  }

  const guestSpendMicros = viewer.isGuest ? costMicros : 0;

  if (
    guestSpendMicros > 0 &&
    !(await claimGuestSpend({ costMicros: guestSpendMicros, now, transaction }))
  ) {
    return { decision: { status: "signUpRequired" }, recorded: false };
  }

  const record = await transaction.usageRecord.create({
    data: {
      costMicros,
      countedAt: kind === "lessonStart" && !preparing ? now : null,
      createdAt: now,
      expiresAt,
      generated,
      guestSpendMicros,
      kind,
      releasedAt: retry || spendOnly ? now : null,
      seconds: seconds ?? 0,
      signings: expiresAt ? 1 : null,
      targetId: retry ? randomUUID() : targetId,
      tutorRevision,
      userId: viewer.userId,
    },
  });

  return { decision, recordId: record.id, recorded: true };
}
