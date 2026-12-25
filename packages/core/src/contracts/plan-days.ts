import { type Subscription } from "@zoonk/db";

/** A company alone, or a network with its schools: whoever's plans could meet. */
export type PlanFamily = { headId: string; memberIds: readonly string[] };

type StoredPlan = Pick<
  Subscription,
  | "cancelAt"
  | "canceledAt"
  | "endedAt"
  | "id"
  | "periodEnd"
  | "periodStart"
  | "plan"
  | "provider"
  | "referenceId"
  | "status"
> & { contract: { coveredIds: string[]; givenById: string | null } | null };

export type HeldPlan = {
  /** Which of the signer's own it covers. Empty means all of them. */
  coveredIds: string[];
  /** Not included. Null for one paid by card, which renews until it's canceled. */
  endsAt: Date | null;
  id: string;
  isTrial: boolean;
  plan: string;
  provider: Subscription["provider"];
  referenceId: string;
  startsAt: Date;
};

export const HELD_PLAN_FIELDS = {
  columns: {
    cancelAt: true,
    canceledAt: true,
    endedAt: true,
    id: true,
    periodEnd: true,
    periodStart: true,
    plan: true,
    provider: true,
    referenceId: true,
    status: true,
  },
  with: { contract: { columns: { coveredIds: true, givenById: true } } },
} as const;

type Coverage = Pick<HeldPlan, "coveredIds" | "referenceId">;

export function listCovered(
  { coveredIds, referenceId }: Coverage,
  family: PlanFamily,
): readonly string[] {
  if (coveredIds.length > 0) {
    return coveredIds;
  }

  return referenceId === family.headId ? family.memberIds : [referenceId];
}

export function coverTheSame(a: Coverage, b: Coverage, family: PlanFamily): boolean {
  const covered = new Set(listCovered(a, family));
  return listCovered(b, family).some((id) => covered.has(id));
}

/** A card's row isn't a plan until its first payment goes through. */
const NEVER_PAID = new Set(["incomplete", "incomplete_expired"]);

/**
 * A plan by card renews, and Stripe's row says when it ended, so a renewal we hear about late closes nothing.
 */
export function toHeldPlan(stored: StoredPlan): HeldPlan | null {
  const { cancelAt, contract, endedAt, periodEnd, periodStart, status } = stored;

  if (!periodStart || NEVER_PAID.has(status ?? "")) {
    return null;
  }

  return {
    coveredIds: contract?.coveredIds ?? [],
    endsAt: endedAt ?? (stored.provider === "stripe" ? cancelAt : periodEnd),
    id: stored.id,
    isTrial: status === "trialing",
    plan: stored.plan,
    provider: stored.provider,
    referenceId: stored.referenceId,
    startsAt: periodStart,
  };
}
