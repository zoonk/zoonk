import { type TransactionClient, type UsageKind, type UsageRecord } from "@zoonk/db";
import { type AllowanceLimit, type UsageDecision } from "../contract";
import { FREE_LESSON_LIMIT, getEstimatedCostMicros } from "../limits";
import { type EntitlementViewer } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import { type Sponsor } from "./find-sponsor";
import { getUsageOpening } from "./rolling-usage";
import {
  type UsageTotals,
  addRewrite,
  addUsage,
  getUsageCounts,
  promotePreparedUsage,
} from "./usage-counts";

export type BundleClaim = { generated: boolean; kind: UsageKind; targetId: string };

export type PricedClaim = BundleClaim & {
  costMicros: number;
  existing: boolean;
  /** Makes again a lesson or a map the learner already claimed, which spends but uses no second slot. */
  rewrites?: boolean;
};

/**
 * Running usage for claims decided one after another in one request: the totals so far and the
 * targets already claimed, which are free again.
 */
export type UsageLedger = {
  claimed: ReadonlySet<string>;
  /** What the company the learner works for already paid for them, when it would pay for these claims. */
  covered?: { organizationId: string; totals: UsageTotals };
  prepared: ReadonlyMap<string, Date>;
  /** Claimed lessons and maps with no work paid for, so making one again spends. */
  unwritten?: ReadonlySet<string>;
  now: Date;
  /** The company that would pay for these claims, with what it already paid for this learner. */
  sponsored?: SponsoredUsage;
  totals: UsageTotals;
  viewer: EntitlementViewer;
};

export type SponsoredUsage = { sponsor: Sponsor; totals: UsageTotals };

function toClaimKey({ kind, targetId }: Pick<UsageRecord, "kind" | "targetId">): string {
  return `${kind}:${targetId}`;
}

/** The targets of `claims` the learner already claimed. */
export async function findClaimedTargets({
  claims,
  client,
  userId,
}: {
  claims: readonly BundleClaim[];
  client: TransactionClient;
  userId: string;
}): Promise<Required<Pick<UsageLedger, "claimed" | "prepared" | "unwritten">>> {
  const byKind = Map.groupBy(claims, (claim) => claim.kind);

  const rows =
    claims.length === 0
      ? []
      : await client.query.usageRecords.findMany({
          columns: {
            countedAt: true,
            createdAt: true,
            generated: true,
            kind: true,
            targetId: true,
          },
          where: {
            OR: [...byKind].map(([kind, ofKind]) => ({
              kind,
              targetId: { in: ofKind.map((claim) => claim.targetId) },
            })),
            userId,
          },
        });

  return {
    claimed: new Set(
      rows
        .filter((row) => row.kind !== "lessonStart" || row.countedAt !== null)
        .map((row) => toClaimKey(row)),
    ),
    prepared: new Map(
      rows
        .filter((row) => row.kind === "lessonStart" && row.countedAt === null)
        .map((row) => [toClaimKey(row), row.createdAt]),
    ),
    // A map is claimed only when there's none and none on its way, so the last one failed.
    unwritten: new Set(
      rows
        .filter(
          (row) =>
            row.kind === "mindMap" ||
            (row.kind === "lessonStart" && row.countedAt !== null && !row.generated),
        )
        .map((row) => toClaimKey(row)),
    ),
  };
}

type Decided = { decision: UsageDecision; recorded: PricedClaim[]; totals: UsageTotals };

/** Whether one more claim of a kind fits the allowance, as if its target were new. */
export function decideNewClaim({
  claim,
  ledger,
}: {
  claim: Omit<BundleClaim, "targetId">;
  ledger: UsageLedger;
}): UsageDecision {
  return evaluateUsage({
    costMicros: getEstimatedCostMicros(claim),
    counts: getUsageCounts(ledger.totals, claim.kind),
    generated: claim.generated,
    kind: claim.kind,
    now: ledger.now,
    tier: ledger.viewer.tier,
  });
}

function decideClaim({
  claim,
  decided,
  ledger,
}: {
  claim: BundleClaim;
  decided: Decided;
  ledger: UsageLedger;
}): Decided {
  if (decided.decision.status !== "allowed") {
    return decided;
  }

  const preparedAt = ledger.prepared.get(toClaimKey(claim));
  const costMicros = preparedAt ? 0 : getEstimatedCostMicros(claim);

  const decision = preparedAt
    ? { status: "allowed" as const }
    : decideNewClaim({ claim, ledger: { ...ledger, totals: decided.totals } });

  if (decision.status !== "allowed") {
    return { ...decided, decision };
  }

  return {
    decision,
    recorded: [...decided.recorded, { ...claim, costMicros, existing: preparedAt !== undefined }],
    totals: preparedAt
      ? promotePreparedUsage({ now: ledger.now, preparedAt, totals: decided.totals })
      : addUsage({ ...claim, costMicros, now: ledger.now, totals: decided.totals }),
  };
}

/** One at a time, so each lesson written counts toward the next one's caps. */
function priceRewrites({
  claims,
  ledger,
}: {
  claims: readonly BundleClaim[];
  ledger: UsageLedger;
}): Decided {
  const rewrites = new Map(
    claims
      .filter((claim) => claim.generated && ledger.unwritten?.has(toClaimKey(claim)))
      .map((claim) => [toClaimKey(claim), claim]),
  );

  return [...rewrites.values()].reduce<Decided>(
    ({ decision: previous, recorded, totals }, claim) => {
      if (previous.status !== "allowed") {
        return { decision: previous, recorded, totals };
      }

      const costMicros = getEstimatedCostMicros(claim);
      const counts = getUsageCounts(totals, claim.kind);

      return {
        decision: evaluateUsage({
          costMicros,
          counts,
          generated: true,
          kind: claim.kind,
          now: ledger.now,
          required: 0,
          tier: ledger.viewer.tier,
        }),
        recorded: [...recorded, { ...claim, costMicros, existing: false, rewrites: true }],
        totals: addRewrite(totals, { costMicros, kind: claim.kind }),
      };
    },
    { decision: { status: "allowed" }, recorded: [], totals: ledger.totals },
  );
}

/**
 * Decides a bundle of claims, all or none, without writing: each new one counts the ones before
 * it, and one the learner already claimed is free. A refused bundle leaves the ledger as it was.
 */
export function decideBundle({
  claims,
  ledger: opened,
}: {
  claims: readonly BundleClaim[];
  ledger: UsageLedger;
}): { decision: UsageDecision; ledger: UsageLedger; recorded: PricedClaim[] } {
  const rewrites = priceRewrites({ claims, ledger: opened });

  if (rewrites.decision.status !== "allowed") {
    return { decision: rewrites.decision, ledger: opened, recorded: [] };
  }

  const ledger = { ...opened, totals: rewrites.totals };

  const fresh = [
    ...new Map(
      claims
        .filter((claim) => !ledger.claimed.has(toClaimKey(claim)))
        .map((claim) => [toClaimKey(claim), claim]),
    ).values(),
  ];

  const lessons = fresh.filter((claim) => claim.kind === "lessonStart").length;

  if (ledger.viewer.tier === "free" && lessons > FREE_LESSON_LIMIT) {
    return {
      decision: {
        limit: {
          availableAt: null,
          limit: FREE_LESSON_LIMIT,
          period: "total",
          resource: "chapterLessons",
          tier: "free",
        },
        status: "limitReached",
      },
      ledger: opened,
      recorded: [],
    };
  }

  if (
    ledger.viewer.tier === "free" &&
    lessons > 0 &&
    ledger.totals.lessonStarts.count + lessons > FREE_LESSON_LIMIT
  ) {
    return {
      decision: { limit: getBundleLimit({ fresh, ledger }), status: "limitReached" },
      ledger: opened,
      recorded: [],
    };
  }

  const decided = fresh.reduce<Decided>(
    (sofar, claim) => decideClaim({ claim, decided: sofar, ledger }),
    rewrites,
  );

  if (decided.decision.status !== "allowed") {
    const decision =
      decided.decision.status === "limitReached" &&
      (decided.decision.limit.period === "rolling30Days" ||
        decided.decision.limit.availableAt !== undefined)
        ? { ...decided.decision, limit: getBundleLimit({ fresh, ledger }) }
        : decided.decision;

    return { decision, ledger: opened, recorded: [] };
  }

  return {
    decision: decided.decision,
    ledger: {
      ...ledger,
      claimed: new Set([...ledger.claimed, ...decided.recorded.map((claim) => toClaimKey(claim))]),
      totals: decided.totals,
    },
    recorded: decided.recorded,
  };
}

function getBundleLimit({
  fresh,
  ledger,
}: {
  fresh: readonly BundleClaim[];
  ledger: UsageLedger;
}): AllowanceLimit {
  const costMicros = fresh.reduce(
    (sum, claim) =>
      sum + (ledger.prepared.has(toClaimKey(claim)) ? 0 : getEstimatedCostMicros(claim)),
    0,
  );

  const checked = [...Map.groupBy(fresh, (claim) => claim.kind)].flatMap(([kind, claims]) => {
    const unprepared = claims.filter((claim) => !ledger.prepared.has(toClaimKey(claim)));

    const required =
      kind === "lessonStart" && ledger.viewer.tier === "free" ? claims.length : unprepared.length;

    if (required === 0) {
      return [];
    }

    const input = {
      costMicros,
      counts: getUsageCounts(ledger.totals, kind),
      generated: unprepared.some((claim) => claim.generated),
      generatedCount: unprepared.filter((claim) => claim.generated).length,
      kind,
      now: ledger.now,
      required,
      tier: ledger.viewer.tier,
    };

    const decision = evaluateUsage(input);
    return [{ decision, opening: getUsageOpening(input) }];
  });

  const limits = checked.flatMap(({ decision, opening }) =>
    decision.status === "limitReached" ? [{ limit: decision.limit, opening }] : [],
  );

  const selected = limits.reduce((latest, next) =>
    (next.opening?.getTime() ?? Number.POSITIVE_INFINITY) >
    (latest.opening?.getTime() ?? Number.POSITIVE_INFINITY)
      ? next
      : latest,
  );

  const availableAt = checked.some(({ opening }) => opening === null)
    ? null
    : checked.reduce<Date>(
        (latest, { opening }) => (opening && opening > latest ? opening : latest),
        ledger.now,
      );

  const limit: AllowanceLimit =
    selected.limit.resource === "lessonStart"
      ? { ...selected.limit, resource: "chapterLessons" }
      : selected.limit;

  return limit.period === "total" ? limit : { ...limit, availableAt };
}
