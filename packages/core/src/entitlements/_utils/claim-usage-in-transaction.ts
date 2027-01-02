import {
  type TransactionClient,
  type UsageKind,
  type UsageRecord,
  eq,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
import { type UsageDecision } from "../contract";
import { estimateCost } from "./admit-sponsor";
import { findClaimPayer, findPaidHold, toOwnTier } from "./claim-payer";
import { type EntitlementViewer, forSubject } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import { type ClaimSubject } from "./find-sponsor";
import { claimGuestSpend, findGuestSiteId } from "./guest-spend-budget";
import { readAttempt } from "./usage-attempt";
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
    const { sponsorOrganizationId: organizationId, userId } = existing;

    const holdId =
      organizationId &&
      (await findPaidHold(transaction, { kind: usageKind, organizationId, targetId, userId }));

    return { decision: toAllowed(holdId), recordId: existing.id, recorded: false };
  }

  const payer = await findClaimPayer({
    costMicros: 0,
    generated: false,
    kind,
    now,
    subject,
    targetId,
    transaction,
    viewer,
  });

  if (payer?.status === "refused") {
    return { decision: payer.decision, recorded: false };
  }

  const sponsor = payer?.status === "admitted" ? payer.sponsor : null;
  const tier = toOwnTier(viewer);

  const decision =
    tier === "free" && !sponsor
      ? evaluateUsage({
          costMicros: 0,
          counts: await countUsage({ client: transaction, kind, now, userId: viewer.userId }),
          generated: false,
          kind,
          now,
          tier,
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

type NewUse = {
  /** Continues a start the limits already admitted, so only its use is recorded. */
  continuing?: boolean;
  /** A background run or retry spends without taking another learner slot. */
  spendOnly?: boolean;
  costMicros?: number;
  generated: boolean;
  kind: UsageKind;
  now: Date;
  preparing?: boolean;
  /** How many of them the run this starts writes, such as a language lesson and those before it. */
  pieces?: number;
  /** What a company that pays sets aside for the whole run this starts, when it's more than a call. */
  runCostMicros?: number;
  seconds?: number;
  /** The goal and lesson the use is for, so a company that sponsors them pays. */
  subject?: ClaimSubject;
  targetId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
};

/** Whether a new use may start, on whose bill, and what it takes from the day of whoever pays. */
async function decideNewUse({
  continuing = false,
  costMicros: reservedCost,
  generated,
  kind,
  now,
  pieces = 1,
  preparing = false,
  required,
  runCostMicros,
  seconds,
  siteId,
  subject,
  targetId,
  transaction,
  viewer,
}: NewUse & { required: number; siteId: string | null }): Promise<{
  costMicros: number;
  decision: UsageDecision;
  sponsorId?: string;
}> {
  const ownCostMicros =
    reservedCost ?? pieces * estimateCost({ company: false, generated, kind, seconds });

  const claim = { generated, kind, now, preparing, subject, targetId, transaction, viewer };

  const payer = await findClaimPayer({
    ...claim,
    continuing,
    costMicros: ownCostMicros,
    required,
    runCostMicros,
  });

  if (payer?.status === "refused") {
    return { costMicros: ownCostMicros, decision: payer.decision };
  }

  const sponsor = payer?.status === "admitted" ? payer.sponsor : null;
  const sponsorId = sponsor?.organizationId;

  // A company's own short course costs far less to start than anything somebody picks alone.
  const isCompanys = siteId !== null || (sponsorId && sponsorId !== viewer.payerId);

  const costMicros =
    isCompanys && reservedCost === undefined
      ? pieces * estimateCost({ company: true, generated, kind })
      : ownCostMicros;

  if (continuing || sponsor) {
    return { costMicros, decision: toAllowed(sponsor?.holdId), sponsorId };
  }

  const counts = await countUsage({ client: transaction, kind, now, userId: viewer.userId });
  const tier = toOwnTier(viewer);

  const own = evaluateUsage({ ...claim, costMicros, counts, required, tier });
  const waits = payer?.status === "waits" && own.status !== "allowed";

  return { costMicros, decision: waits ? payer.decision : own };
}

export async function claimUsageInTransaction({
  expiresAt,
  tutorRevision,
  viewer: asked,
  ...use
}: NewUse & { expiresAt?: Date; tutorRevision?: number }): Promise<UsageClaim> {
  const {
    generated,
    kind,
    now,
    preparing = false,
    seconds,
    spendOnly,
    subject,
    targetId,
    transaction,
  } = use;

  const viewer = await forSubject(
    transaction,
    asked,
    kind === "lessonStart" ? { ...subject, lessonId: targetId } : subject,
  );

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

  const siteId = await findGuestSiteId({ transaction, viewer });

  const { costMicros, decision, sponsorId } = await decideNewUse({
    ...use,
    required: Number(!retry),
    siteId,
    targetId: holdTarget,
    viewer,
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
      sponsorOrganizationId: sponsorId,
      targetId: recordTarget,
      tutorRevision,
      userId: viewer.userId,
    },
  });

  return { decision, recordId, recorded: true };
}
