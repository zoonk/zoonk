import { randomUUID } from "node:crypto";
import { type TransactionClient, type UsageKind, type UsageRecord } from "@zoonk/db";
import { findHold } from "../../brands/billing/holds";
import { type UsageDecision } from "../contract";
import { getEstimatedCostMicros } from "../limits";
import { admitSponsor, getCompanyCostMicros, toUsageHold } from "./admit-sponsor";
import { type EntitlementViewer } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import { type ClaimSubject } from "./find-sponsor";
import { claimGuestSpend } from "./guest-spend-budget";
import { countUsage } from "./usage-counts";

type UsageClaim = { decision: UsageDecision; recorded: boolean; recordId?: string };

function toAllowed(holdId?: string | null): UsageDecision {
  return holdId ? { holdId, status: "allowed" } : { status: "allowed" };
}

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

/** A company that paid to write the lesson ahead still decides the start apart: its bill may be full. */
async function reuseClaim({
  existing,
  preparing,
  subject,
  transaction,
  usageKind,
  viewer,
  now,
}: {
  usageKind: UsageKind;
  existing: UsageRecord;
  preparing: boolean;
  subject?: ClaimSubject;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
  now: Date;
}): Promise<UsageClaim> {
  const { kind, targetId } = existing;

  if (kind !== "lessonStart" || preparing || existing.countedAt !== null) {
    const hold = existing.sponsorOrganizationId
      ? await findHold({ db: transaction, ...toUsageHold({ kind: usageKind, targetId }) })
      : null;

    return { decision: toAllowed(hold?.id), recordId: existing.id, recorded: false };
  }

  const sponsor = await admitSponsor({
    generated: false,
    kind,
    now,
    subject,
    targetId,
    transaction,
    viewer,
  });

  const decision =
    viewer.tier === "free" && !sponsor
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
    data: { countedAt: replayedAt ?? now, sponsorOrganizationId: sponsor?.organizationId ?? null },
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

/** Guests on a company's site, or in a goal started there, spend that company's day. */
async function findGuestSiteId({
  subject,
  transaction,
  viewer,
}: {
  subject?: ClaimSubject;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<string | null> {
  if (!viewer.isGuest) {
    return null;
  }

  const goal =
    subject?.goalId && !viewer.organizationId
      ? await transaction.goal.findFirst({
          select: { organizationId: true },
          where: { id: subject.goalId, userId: viewer.userId },
        })
      : null;

  return viewer.organizationId ?? goal?.organizationId ?? null;
}

function estimateCost({
  company,
  generated,
  kind,
  seconds,
}: {
  company: boolean;
  generated: boolean;
  kind: UsageKind;
  seconds?: number;
}): number {
  return company
    ? getCompanyCostMicros({ generated, kind })
    : getEstimatedCostMicros({ generated, kind, seconds });
}

/** Takes a guest's cost from the day guests share; an account's has its own allowance. */
async function takesGuestSpend({
  costMicros,
  now,
  siteId,
  transaction,
  viewer,
}: {
  costMicros: number;
  now: Date;
  siteId: string | null;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<boolean> {
  return (
    !viewer.isGuest ||
    costMicros === 0 ||
    claimGuestSpend({ costMicros, now, organizationId: siteId, transaction })
  );
}

export async function claimUsageInTransaction({
  continuing = false,
  costMicros: reservedCost,
  expiresAt,
  tutorRevision,
  generated,
  preparing = false,
  kind,
  now,
  seconds,
  subject,
  targetId,
  transaction,
  viewer,
}: {
  /** Continues a start the limits already admitted, so only its use is recorded. */
  continuing?: boolean;
  costMicros?: number;
  expiresAt?: Date;
  tutorRevision?: number;
  generated: boolean;
  preparing?: boolean;
  kind: UsageKind;
  now: Date;
  seconds?: number;
  /** The goal and lesson the use is for, so a company that sponsors them pays. */
  subject?: ClaimSubject;
  targetId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<UsageClaim> {
  const existing = await transaction.usageRecord.findUnique({
    where: { userUsageTarget: { kind, targetId, userId: viewer.userId } },
  });

  const retry = retriesPaidMessage(existing, tutorRevision);

  if (existing && !retry) {
    return reuseClaim({ existing, now, preparing, subject, transaction, usageKind: kind, viewer });
  }

  const recordTarget = retry ? randomUUID() : targetId;

  const sponsor = await admitSponsor({
    generated,
    kind,
    now,
    preparing,
    subject,
    targetId: recordTarget,
    transaction,
    viewer,
  });

  const siteId = await findGuestSiteId({ subject, transaction, viewer });

  const costMicros =
    reservedCost ??
    estimateCost({ company: sponsor !== null || siteId !== null, generated, kind, seconds });

  const decision: UsageDecision =
    continuing || sponsor
      ? toAllowed(sponsor?.holdId)
      : evaluateUsage({
          costMicros,
          counts: await countUsage({ client: transaction, kind, now, userId: viewer.userId }),
          generated,
          kind,
          now,
          preparing,
          required: Number(!retry),
          tier: viewer.tier,
        });

  if (decision.status !== "allowed") {
    return { decision, recorded: false };
  }

  if (!(await takesGuestSpend({ costMicros, now, siteId, transaction, viewer }))) {
    return { decision: { status: "signUpRequired" }, recorded: false };
  }

  const record = await transaction.usageRecord.create({
    data: {
      costMicros,
      countedAt: kind === "lessonStart" && !preparing ? now : null,
      createdAt: now,
      expiresAt,
      generated,
      guestSpendMicros: viewer.isGuest ? costMicros : 0,
      kind,
      releasedAt: retry ? now : null,
      seconds: seconds ?? 0,
      signings: expiresAt ? 1 : null,
      sponsorOrganizationId: sponsor?.organizationId,
      targetId: recordTarget,
      tutorRevision,
      userId: viewer.userId,
    },
  });

  return { decision, recordId: record.id, recorded: true };
}
