import "server-only";
import { randomUUID } from "node:crypto";
import { type BrandHold, type TransactionClient, type UsageKind } from "@zoonk/db";
import { LESSON_HOLD_MICROS, toWorkKey } from "../../brands/billing/_utils/bill-amounts";
import { type HoldAsk } from "../../brands/billing/holds";
import { type OwnLearningHold, holdOwnLearning } from "../../teams/cover/hold-own-learning";
import { type UsageDecision } from "../contract";
import { type AdmittedSponsor, toUsageHold } from "./admit-sponsor";
import { type EntitlementViewer } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import { type ClaimSubject } from "./find-sponsor";
import { countUsage } from "./usage-counts";

/** What a call on the phone sets aside ends with the call, as a practice's does. */
const CALL_KEY = "call:own";

type OwnUse = { kind: UsageKind; targetId: string };

/**
 * One for each claim: what people pick alone is shared by everybody, so a key by lesson or by map would stop the
 * next company from paying for it. A goal is one person's already.
 */
function toOwnHold({ generated, kind, targetId }: OwnUse & { generated: boolean }) {
  if (kind === "conversation" && !generated) {
    return { id: `${CALL_KEY}:${targetId}`, work: "practice" as const };
  }

  const { id, work } = toUsageHold({ kind, targetId });
  return { id: kind === "goal" ? id : `${id}:${randomUUID()}`, work };
}

export function listOwnAsks({
  costMicros,
  generated,
  kind,
  runCostMicros,
  targetId,
}: OwnUse & { costMicros: number; generated: boolean; runCostMicros?: number }): HoldAsk[] {
  if (runCostMicros !== undefined) {
    return [{ costMicros: runCostMicros, id: `${kind}:${targetId}`, work: "system" }];
  }

  if (kind === "codeRun" || costMicros === 0) {
    return [];
  }

  return [
    {
      ...toOwnHold({ generated, kind, targetId }),
      ...(kind === "lessonStart" ? { micros: LESSON_HOLD_MICROS } : { costMicros }),
    },
  ];
}

/** What a company set aside for this use of this person's, while its work goes on. */
export function findOwnHold(
  db: TransactionClient,
  {
    kind,
    organizationId,
    targetId,
    userId,
  }: OwnUse & {
    /** Only on this company's bill, for whoever worked for another one before. */
    organizationId: string;
    userId: string;
  },
): Promise<BrandHold | null> {
  const { id, work } = toUsageHold({ kind, targetId });

  return db.query.brandHolds
    .findFirst({
      orderBy: { id: "desc" },
      where: {
        organizationId,
        settledAt: { isNull: true },
        userId,
        workKey: { like: `${toWorkKey(work, `${id}:`)}%` },
      },
    })
    .then((row) => row ?? null);
}

/**
 * What companies set aside for a lesson of ours that's being written, the newest first. One request at a time is
 * admitted for a lesson, and what it set aside ends with its writing, so an open one says who pays.
 */
export function listAskedLessonHolds(
  db: TransactionClient,
  lessonId: string,
): Promise<Pick<BrandHold, "id">[]> {
  return db.query.brandHolds.findMany({
    columns: { id: true },
    orderBy: { id: "desc" },
    where: {
      settledAt: { isNull: true },
      // One nobody picked is a course a company has written, which its own work pays for.
      userId: { isNotNull: true },
      workKey: { like: `${toWorkKey("lesson", `${lessonId}:`)}%` },
    },
  });
}

/** Whether this company pays for a lesson they started, so what goes on in it is its own to finish. */
export async function isPaidStart(
  db: TransactionClient,
  {
    lessonId,
    organizationId,
    userId,
  }: { lessonId?: string | null; organizationId: string; userId: string },
): Promise<boolean> {
  const start = lessonId
    ? await db.query.usageRecords.findFirst({
        columns: { sponsorOrganizationId: true },
        where: { kind: "lessonStart", targetId: lessonId, userId },
      })
    : null;

  return start?.sponsorOrganizationId === organizationId;
}

/** Sets money aside again for work that starts over under a claim its company already admitted. */
export function holdOwnAgain(
  tx: TransactionClient,
  {
    costMicros,
    goalId,
    kind,
    lessonId,
    now,
    organizationId,
    started,
    targetId,
    userId,
  }: OwnUse & {
    costMicros: number;
    goalId?: string | null;
    lessonId?: string | null;
    now: Date;
    organizationId: string;
    /** The company admitted it before, so a full bill doesn't stop it. */
    started: boolean;
    userId: string;
  },
): Promise<OwnLearningHold> {
  return holdOwnLearning(tx, {
    asks: listOwnAsks({ costMicros, generated: true, kind, targetId }),
    goalId,
    kind,
    lessonId,
    now,
    organizationId,
    started,
    userId,
  });
}

/** `waits`: their own free plan answers first, and `decision` once it has nothing left. */
export type AdmittedCover =
  | { decision: Exclude<UsageDecision, { status: "allowed" }>; status: "refused" | "waits" }
  | { sponsor: AdmittedSponsor; status: "admitted" };

/**
 * The company somebody works for takes a claim on something they picked alone, within what Plus allows. Null leaves
 * it to the free plan everybody has, and so does a full bill: never to a Plus that nobody pays for.
 */
export async function admitCover({
  continuing = false,
  costMicros,
  generated,
  kind,
  now,
  preparing = false,
  required,
  runCostMicros,
  subject,
  targetId,
  transaction,
  viewer: { payerId, userId },
}: OwnUse & {
  /** Goes on with something already admitted. */
  continuing?: boolean;
  costMicros: number;
  generated: boolean;
  now: Date;
  preparing?: boolean;
  required?: number;
  runCostMicros?: number;
  subject?: ClaimSubject;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<AdmittedCover | null> {
  if (!payerId) {
    return null;
  }

  const decision = continuing
    ? ({ status: "allowed" } as const)
    : evaluateUsage({
        costMicros,
        counts: await countUsage({ client: transaction, kind, now, sponsorId: payerId, userId }),
        generated,
        kind,
        now,
        preparing,
        required,
        tier: "plus",
      });

  if (decision.status !== "allowed") {
    return { decision, status: "refused" };
  }

  const held = await holdOwnLearning(transaction, {
    asks: listOwnAsks({ costMicros, generated, kind, runCostMicros, targetId }),
    goalId: subject?.goalId ?? (kind === "goal" ? targetId : null),
    kind,
    lessonId: kind === "lessonStart" ? targetId : subject?.lessonId,
    now,
    organizationId: payerId,
    started: continuing,
    userId,
  });

  if (held.status === "waits") {
    return { decision: { limit: held.limit, status: "limitReached" }, status: "waits" };
  }

  return held.status === "held"
    ? { sponsor: { holdId: held.holdId, organizationId: payerId }, status: "admitted" }
    : null;
}
