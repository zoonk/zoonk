import { addDays, earliest } from "@zoonk/utils/calendar-day";

/** A company alone, or a network with its schools: whoever's plans could meet. */
export type PlanFamily = { headId: string; memberIds: readonly string[] };

export type HeldPlan = {
  /** Which of the signer's own it covers. Empty means all of them. */
  coveredIds: string[];
  id: string;
  isCard: boolean;
  /** Agreed and still to start. */
  isUpcoming: boolean;
  /** Its own last day. Null while nothing of its own ends it. */
  lastDay: Date | null;
  plan: string;
  referenceId: string;
  /** The ones that take its place, from their first day. */
  replacedBy: { id: string; startsOn: Date }[];
  startsOn: Date;
};

type Coverage = Pick<HeldPlan, "coveredIds" | "referenceId">;
type NewPlan = Coverage & { endsOn: Date; startsOn: Date };

function listCovered({ coveredIds, referenceId }: Coverage, family: PlanFamily): readonly string[] {
  if (coveredIds.length > 0) {
    return coveredIds;
  }

  return referenceId === family.headId ? family.memberIds : [referenceId];
}

export function coverTheSame(a: Coverage, b: Coverage, family: PlanFamily): boolean {
  const covered = new Set(listCovered(a, family));
  return listCovered(b, family).some((id) => covered.has(id));
}

/** Where it stops, without the ones that are taken back. Null while it goes on. */
function findStop(
  { lastDay, replacedBy }: HeldPlan,
  takenBack: ReadonlySet<string> = new Set(),
): Date | null {
  const ends = [
    ...(lastDay ? [lastDay] : []),
    ...replacedBy
      .filter(({ id }) => !takenBack.has(id))
      .map(({ startsOn }) => addDays(startsOn, -1)),
  ];

  return ends.length > 0 ? earliest(...ends) : null;
}

/**
 * The first day a new plan can have, for the form that offers it and the write that takes it: today when no plan
 * has it, or else tomorrow. So one plan never takes a day from another that already had it, and what a day cost is
 * never counted twice or moved.
 */
export function findFirstStart(plans: readonly HeldPlan[], today: Date): Date {
  const hasToday = plans.some((plan) => {
    const stop = findStop(plan);
    return plan.startsOn <= today && (stop === null || stop >= today);
  });

  return hasToday ? addDays(today, 1) : today;
}

/**
 * What a new contract changes, which our team is told before it signs. Only one can wait to start, so one that
 * didn't yet is taken back, and the one that runs stops the day before. Where one can be written down for days that
 * passed, one that began on them or later is taken back too.
 */
export function findChanged<Plan extends HeldPlan>({
  asked,
  family,
  plans,
}: {
  asked: NewPlan;
  family: PlanFamily;
  plans: readonly Plan[];
}): { stops: Plan[]; takesBack: Plan[] } {
  const theirs = plans.filter((plan) => coverTheSame(asked, plan, family));

  const meets = (plan: Plan, stop: Date | null) =>
    plan.startsOn <= asked.endsOn && (stop === null || stop >= asked.startsOn);

  const takesBack = theirs.filter(
    (plan) =>
      !plan.isCard &&
      (plan.isUpcoming
        ? plan.referenceId === asked.referenceId || meets(plan, findStop(plan))
        : plan.startsOn >= asked.startsOn && meets(plan, findStop(plan))),
  );

  const back = new Set(takesBack.map(({ id }) => id));

  return {
    stops: theirs.filter((plan) => !back.has(plan.id) && meets(plan, findStop(plan, back))),
    takesBack,
  };
}

/** Somebody else signed it, for more places than the new one covers, so it's theirs to change. */
export function leavesOthers({
  asked,
  family,
  plan,
}: {
  asked: Coverage;
  family: PlanFamily;
  plan: Coverage;
}): boolean {
  const covered = new Set(listCovered(asked, family));

  return (
    plan.referenceId !== asked.referenceId &&
    listCovered(plan, family).some((id) => !covered.has(id))
  );
}
