import { randomUUID } from "node:crypto";
import {
  type TransactionClient,
  type UsageKind,
  type UsageRecord,
  eq,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
import { findHold } from "../../brands/billing/holds";
import { type UsageDecision } from "../contract";
import { getEstimatedCostMicros } from "../limits";
import { admitSponsor, getCompanyCostMicros, toRunHold, toUsageHold } from "./admit-sponsor";
import { type EntitlementViewer } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import { type ClaimSubject } from "./find-sponsor";
import { claimGuestSpend, findGuestSiteId } from "./guest-spend-budget";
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

  const [event] = (
    await transaction.execute<{ startedAt: Date }>(sql`
    SELECT started_at AS "startedAt" FROM learning_events
    WHERE user_id = ${userId}::uuid AND kind = 'lesson'
      AND content_ids @> jsonb_build_object('lessonId', ${lessonId}::text)
    ORDER BY started_at ASC LIMIT 1
  `)
  ).rows;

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
      ? ((await findHold({ db: transaction, ...toRunHold({ kind: usageKind, targetId }) })) ??
        (await findHold({ db: transaction, ...toUsageHold({ kind: usageKind, targetId }) })))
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

  foundRow(
    await transaction
      .update(tables.usageRecords)
      .set({ countedAt: replayedAt ?? now, sponsorOrganizationId: sponsor?.organizationId ?? null })
      .where(eq(tables.usageRecords.id, existing.id))
      .returning({ id: tables.usageRecords.id }),
  );

  return { decision: { status: "allowed" }, recordId: existing.id, recorded: true };
}

/** Retrying a partial answer spends again but does not use a second tutor message. */
function retriesPaidMessage(existing: UsageRecord | undefined, revision?: number) {
  return (
    existing?.kind === "tutorMessage" &&
    revision !== undefined &&
    revision > 1 &&
    revision !== existing.tutorRevision
  );
}

/**
 * Whether the claim pays again for a use the learner already has. A lesson that has to be written
 * again (`rewritten`, its start) spends but uses no second start, on the lesson's own hold. An
 * outline or a map is claimed only when there's none and none on its way, so the last one failed.
 */
function readAttempt({
  existing,
  generated,
  spendOnly,
  targetId,
  tutorRevision,
}: {
  existing: UsageRecord | undefined;
  generated: boolean;
  spendOnly?: boolean;
  targetId: string;
  tutorRevision?: number;
}) {
  if (existing?.kind === "lessonStart" && generated && !existing.generated) {
    return { holdTarget: targetId, recordTarget: randomUUID(), retry: true, rewritten: existing };
  }

  if (existing?.kind === "outline" || existing?.kind === "mindMap") {
    return { holdTarget: targetId, recordTarget: randomUUID(), retry: true };
  }

  if (spendOnly && !existing) {
    return { holdTarget: targetId, recordTarget: targetId, retry: true };
  }

  const retry = retriesPaidMessage(existing, tutorRevision);
  const recordTarget = retry ? randomUUID() : targetId;
  return { holdTarget: recordTarget, recordTarget, retry };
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

/** The start a rewrite renews names its writer again, so others who want the lesson join it. */
async function recordUse({
  rewritten,
  transaction,
  values,
}: {
  rewritten?: UsageRecord;
  transaction: TransactionClient;
  values: typeof tables.usageRecords.$inferInsert;
}): Promise<string> {
  const record = foundRow(await transaction.insert(tables.usageRecords).values(values).returning());

  if (rewritten) {
    await transaction
      .update(tables.usageRecords)
      .set({ generated: true })
      .where(eq(tables.usageRecords.id, rewritten.id));
  }

  return record.id;
}

export async function claimUsageInTransaction({
  continuing = false,
  spendOnly,
  costMicros: reservedCost,
  expiresAt,
  tutorRevision,
  generated,
  preparing = false,
  kind,
  now,
  runCostMicros,
  seconds,
  subject,
  targetId,
  transaction,
  viewer,
}: {
  /** Continues a start the limits already admitted, so only its use is recorded. */
  continuing?: boolean;
  /** A background run or retry spends without taking another learner slot. */
  spendOnly?: boolean;
  costMicros?: number;
  expiresAt?: Date;
  tutorRevision?: number;
  generated: boolean;
  preparing?: boolean;
  kind: UsageKind;
  now: Date;
  /** What a company that pays sets aside for the whole run this starts, when it's more than a call. */
  runCostMicros?: number;
  seconds?: number;
  /** The goal and lesson the use is for, so a company that sponsors them pays. */
  subject?: ClaimSubject;
  targetId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<UsageClaim> {
  const existing = await transaction.query.usageRecords.findFirst({
    where: { kind, targetId, userId: viewer.userId },
  });

  const { holdTarget, recordTarget, retry, rewritten } = readAttempt({
    existing,
    generated,
    spendOnly,
    targetId,
    tutorRevision,
  });

  if (existing && !retry) {
    return reuseClaim({ existing, now, preparing, subject, transaction, usageKind: kind, viewer });
  }

  const sponsor = await admitSponsor({
    generated,
    kind,
    now,
    preparing,
    runCostMicros,
    subject,
    targetId: holdTarget,
    transaction,
    viewer,
  });

  const siteId = await findGuestSiteId({ transaction, viewer });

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

  const recordId = await recordUse({
    rewritten,
    transaction,
    values: {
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

  return { decision, recordId, recorded: true };
}
