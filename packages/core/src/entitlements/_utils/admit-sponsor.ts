import "server-only";
import { type TransactionClient, type UsageKind } from "@zoonk/db";
import {
  FINISHED_LESSON_MICROS,
  type HoldWork,
  LESSON_DAY_MICROS,
  LESSON_HOLD_MICROS,
  toFinishKey,
} from "../../brands/billing/_utils/bill-amounts";
import { type HoldAsk, placeHolds } from "../../brands/billing/holds";
import { getEstimatedCostMicros } from "../limits";
import { type EntitlementViewer } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import {
  type ClaimSubject,
  type Sponsor,
  findLessonSponsor,
  findWorkSponsor,
} from "./find-sponsor";
import { countUsage } from "./usage-counts";

/** A company's plan is laid out from its own short course, so starting one costs far less than a goal. */
const COMPANY_GOAL_MICROS = 100_000;

const WORK: Partial<Record<UsageKind, HoldWork>> = {
  goal: "goal",
  lessonStart: "lesson",
  mindMap: "map",
  outline: "outline",
};

export function toUsageHold({
  kind,
  targetId,
}: {
  kind: UsageKind;
  targetId: string;
}): Pick<HoldAsk, "id" | "work"> {
  const work = WORK[kind];
  return work ? { id: targetId, work } : { id: `${kind}:${targetId}`, work: "call" };
}

/** The hold of a claim that sets aside a whole run's cost, which ends with its workflow. */
export function toRunHold({
  kind,
  targetId,
}: {
  kind: UsageKind;
  targetId: string;
}): Pick<HoldAsk, "id" | "work"> {
  return { id: `${kind}:${targetId}`, work: "system" };
}

/** What a claim on a company's site takes from the day of whoever makes it. */
export function getCompanyCostMicros({
  generated,
  kind,
}: {
  generated: boolean;
  kind: UsageKind;
}): number {
  if (kind === "goal") {
    return COMPANY_GOAL_MICROS;
  }

  if (kind === "codeRun" || kind === "conversation") {
    return 0;
  }

  return kind === "lessonStart" && generated
    ? LESSON_DAY_MICROS
    : getEstimatedCostMicros({ generated, kind });
}

/** What a claim takes from the day of whoever makes it, on a company's site or not. */
export function estimateCost({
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

function listAiAsks({
  generated,
  kind,
  targetId,
}: {
  generated: boolean;
  kind: UsageKind;
  targetId: string;
}): HoldAsk[] {
  const hold = toUsageHold({ kind, targetId });

  if (kind === "lessonStart") {
    return generated ? [{ ...hold, micros: LESSON_HOLD_MICROS }] : [];
  }

  const costMicros = getCompanyCostMicros({ generated, kind });
  return costMicros > 0 ? [{ ...hold, costMicros }] : [];
}

type SponsoredClaim = {
  generated: boolean;
  kind: UsageKind;
  now: Date;
  preparing?: boolean;
  /** What a run the claim starts is expected to cost, when that's more than a single call. */
  runCostMicros?: number;
  subject?: ClaimSubject;
  targetId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
};

function findClaimSponsor({
  kind,
  now,
  subject,
  targetId,
  transaction,
  viewer,
}: Pick<
  SponsoredClaim,
  "kind" | "now" | "subject" | "targetId" | "transaction" | "viewer"
>): Promise<Sponsor | null> {
  const { isGuest, organizationId, userId } = viewer;

  if (isGuest || kind === "conversation") {
    return Promise.resolve(null);
  }

  return kind === "lessonStart"
    ? findLessonSponsor({
        db: transaction,
        now,
        subject: { ...subject, lessonId: targetId },
        userId,
      })
    : findWorkSponsor({ db: transaction, now, organizationId, subject, userId });
}

export function listHoldAsks({
  generated,
  kind,
  preparing = false,
  runCostMicros,
  sponsor,
  targetId,
  userId,
}: {
  generated: boolean;
  kind: UsageKind;
  preparing?: boolean;
  runCostMicros?: number;
  sponsor: Pick<Sponsor, "billsFinish">;
  targetId: string;
  userId: string;
}): HoldAsk[] {
  if (runCostMicros !== undefined) {
    return [{ ...toRunHold({ kind, targetId }), costMicros: runCostMicros }];
  }

  return [
    ...listAiAsks({ generated, kind, targetId }),
    ...(kind === "lessonStart" && !preparing && sponsor.billsFinish
      ? [
          {
            id: toFinishKey({ lessonId: targetId, userId }),
            micros: FINISHED_LESSON_MICROS,
            work: "finish" as const,
          },
        ]
      : []),
  ];
}

export type AdmittedSponsor = { holdId: string | null; organizationId: string };

/**
 * The company takes a claim when it pays for this work, its bill has room and the person isn't
 * past what Plus allows on that company's bill. Null leaves the claim to the learner's own plan.
 */
export async function admitSponsor(claim: SponsoredClaim): Promise<AdmittedSponsor | null> {
  const { generated, kind, now, preparing = false, subject, targetId, transaction } = claim;
  const { userId } = claim.viewer;
  const sponsor = await findClaimSponsor(claim);

  if (!sponsor) {
    return null;
  }

  const { organizationId } = sponsor;

  const decision = evaluateUsage({
    costMicros: claim.runCostMicros ?? getCompanyCostMicros({ generated, kind }),
    counts: await countUsage({ client: transaction, kind, now, sponsorId: organizationId, userId }),
    generated,
    kind,
    now,
    preparing,
    tier: "plus",
  });

  if (decision.status !== "allowed") {
    return null;
  }

  const asks = listHoldAsks({
    generated,
    kind,
    preparing,
    runCostMicros: claim.runCostMicros,
    sponsor,
    targetId,
    userId,
  });

  const held = await placeHolds(transaction, {
    asks,
    goalId: sponsor.goalId ?? (kind === "goal" ? targetId : null),
    lessonId: kind === "lessonStart" ? targetId : subject?.lessonId,
    now,
    organizationId,
    started: sponsor.started,
    userId,
  });

  if (held.status !== "held") {
    return null;
  }

  // A lesson's own work comes first in `asks`; a finish alone has no calls to pay for.
  return { holdId: asks[0]?.work === "finish" ? null : (held.ids[0] ?? null), organizationId };
}
