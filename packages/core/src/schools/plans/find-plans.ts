import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type Contract, getStart } from "../../contracts/contract";
import { lockPlanDays } from "../../contracts/held-plans";
import { type PlanFamily, coverTheSame } from "../../contracts/plan-changes";
import { readContracts } from "../../contracts/read-contracts";
import { isOwnTrial } from "../../contracts/trials";
import { type StoredCard, readCards } from "../billing/card-rows";

/** A plan that has days, or had them, by contract or by card. */
export type HeldPlan = {
  /** Which of a network's schools it covers. Empty means all of them. */
  coveredIds: string[];
  /** When it stops, not included. Null for a card, which renews until it's canceled. */
  endsAt: Date | null;
  /** A trial made already over: whoever opened the school had their days with another. */
  hadNoDays: boolean;
  id: string;
  isCard: boolean;
  isTrial: boolean;
  /** Its card hasn't paid a first month yet, which takes Stripe an hour, or two weeks of asking when it's refused. */
  isUnpaid: boolean;
  plan: string;
  /** The school or the network that has it. */
  referenceId: string;
  startsAt: Date;
};

export type PlanNow = {
  current: HeldPlan | null;
  /** The one that ended last, when it has none now. */
  last: HeldPlan | null;
  /** The first of those agreed for later. */
  next: HeldPlan | null;
};

/** `lenderId` is its network, whose plan may cover it. */
type Holder = { id: string; lenderId: string | null };

export const NO_PLANS: PlanNow = { current: null, last: null, next: null };

function toCardPlan({
  cancelAt,
  endedAt,
  id,
  plan,
  referenceId,
  seats,
  startedAt,
  status,
}: StoredCard): HeldPlan[] {
  return startedAt
    ? [
        {
          coveredIds: [],
          // Only Stripe ends it, so a renewal we hear about late closes nothing.
          endsAt: endedAt ?? cancelAt,
          hadNoDays: false,
          id,
          isCard: true,
          isTrial: status === "trialing",
          isUnpaid: seats === null,
          plan,
          referenceId,
          startsAt: startedAt,
        },
      ]
    : [];
}

function toContractPlan(contract: Contract): HeldPlan[] {
  const { coveredIds, organizationId, plan, price, stopsOn, subscriptionId, timeZone } = contract;
  const startsAt = getStart(contract);

  return contract.state === "agreed" &&
    organizationId &&
    plan &&
    startsAt &&
    stopsOn &&
    subscriptionId
    ? [
        {
          coveredIds,
          endsAt: getStartOfLocalDay({ localDate: addDays(stopsOn, 1), timeZone }),
          hadNoDays:
            isOwnTrial(contract) && contract.startsOn?.getTime() === contract.endsOn?.getTime(),
          id: subscriptionId,
          isCard: false,
          isTrial: price === null,
          isUnpaid: false,
          plan,
          referenceId: organizationId,
          startsAt,
        },
      ]
    : [];
}

type Asked = { db?: TransactionClient; now: Date };

/** A card's come first: it may have begun in the middle of a day. */
export async function readPlans({
  organizationIds,
  ...asked
}: Asked & { organizationIds: readonly string[] }): Promise<HeldPlan[]> {
  if (organizationIds.length === 0) {
    return [];
  }

  // Every page of a school waits for this.
  const [cards, contracts] = await Promise.all([
    readCards({ db: asked.db, organizationIds }),
    readContracts({ ...asked, organizationIds, product: "schools" }),
  ]);

  return [
    ...cards.flatMap((card) => toCardPlan(card)),
    ...contracts.flatMap((contract) => toContractPlan(contract)),
  ];
}

function reaches(plan: HeldPlan, { id, lenderId }: Holder): boolean {
  return (
    plan.referenceId === id ||
    (plan.referenceId === lenderId &&
      (plan.coveredIds.length === 0 || plan.coveredIds.includes(id)))
  );
}

function pickNow(plans: readonly HeldPlan[], now: Date): PlanNow {
  const withDays = plans.filter(({ endsAt, startsAt }) => endsAt === null || startsAt < endsAt);

  const current =
    withDays.find(({ endsAt, startsAt }) => startsAt <= now && (endsAt === null || now < endsAt)) ??
    null;

  const [last] = withDays
    .filter(({ endsAt }) => endsAt !== null && endsAt <= now)
    .toSorted((a, b) => Number(b.endsAt) - Number(a.endsAt));

  const [next] = withDays
    .filter(({ startsAt }) => startsAt > now)
    .toSorted((a, b) => Number(a.startsAt) - Number(b.startsAt));

  return { current, last: current ? null : (last ?? null), next: next ?? null };
}

/**
 * The one question that decides what's open: does a school have a plan now, its own or its network's, given by our
 * team or paid by card? How it's paid, or whether it was, is never asked.
 */
export async function findPlans<Id extends string>({
  holders,
  ...asked
}: Asked & { holders: readonly (Holder & { id: Id })[] }): Promise<Map<Id, PlanNow>> {
  const organizationIds = holders.flatMap(({ id, lenderId }) => (lenderId ? [id, lenderId] : [id]));
  const plans = await readPlans({ ...asked, organizationIds: [...new Set(organizationIds)] });

  return new Map(
    holders.map((holder) => {
      // Its own comes first, in case it joined a network that lends one too.
      const theirs = plans
        .filter((plan) => reaches(plan, holder))
        .toSorted(
          (a, b) => Number(b.referenceId === holder.id) - Number(a.referenceId === holder.id),
        );

      return [holder.id, pickNow(theirs, asked.now)];
    }),
  );
}

export async function findPlan({ holder, ...asked }: Asked & { holder: Holder }): Promise<PlanNow> {
  const plans = await findPlans({ holders: [holder], ...asked });
  return plans.get(holder.id) ?? NO_PLANS;
}

type Days = Pick<HeldPlan, "endsAt" | "startsAt">;

function shareDays(a: Days, b: Days): boolean {
  return (
    (a.endsAt === null || b.startsAt < a.endsAt) &&
    (b.endsAt === null || (a.startsAt < b.endsAt && b.startsAt < b.endsAt))
  );
}

/**
 * The plans already on these days for anyone a new one covers. Whoever makes a plan by itself, or keeps one that was
 * stopping, asks here in the transaction that writes it: until it ends nobody else makes one, so of two at the same
 * moment the second sees the first.
 */
export async function claimPlanDays({
  asked,
  family,
  now,
  tx,
}: {
  /** `endsAt` is null for every day from `startsAt` on. */
  asked: Days & { schoolId: string };
  family: PlanFamily;
  now: Date;
  tx: TransactionClient;
}): Promise<HeldPlan[]> {
  await lockPlanDays(tx, { headId: family.headId, product: "schools" });
  const plans = await readPlans({ db: tx, now, organizationIds: family.memberIds });
  const coverage = { coveredIds: [], referenceId: asked.schoolId };

  return plans.filter((plan) => shareDays(asked, plan) && coverTheSame(coverage, plan, family));
}
