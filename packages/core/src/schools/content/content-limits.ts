import { type ContentLimit, getPot } from "../../library/official-units/claim-writing";
import { type SchoolPlanName } from "../plans/school-plan";

/** A month's, for every teacher with no plan together, and the most of it one of them takes. */
const ALONE_MONTH_USD = 25;
const ALONE_TEACHER_USD = 3;
/** A month's, for every trial together: anybody can open one, and another. */
const TRIALS_MONTH_USD = 150;
/** For one trial, which is enough for the first unit of a couple of classes. */
const TRIAL_USD = 30;

/** Each new class and lesson is everyone's from then on, so what a school pays covers more than its own. */
const USD_A_STUDENT = { school: 2, schoolAndLessons: 10 } as const satisfies Record<
  SchoolPlanName,
  number
>;

/** One grade of one subject, which the smallest school needs whole. */
const LEAST_USD = 100;
/** Past a whole country's curriculum, so nothing honest needs more. */
const MOST_USD = 5000;

/** What a plan says about how much it may have written. */
export type PlanTerms = {
  /** What our team set for this one. Null for the usual amount. */
  contentUsd: number | null;
  isTrial: boolean;
  name: SchoolPlanName;
  /** The students it was agreed for, or counted by its bill. */
  students: number;
  subscriptionId: string;
};

function getUsualUsd({ name, students }: Pick<PlanTerms, "name" | "students">): number {
  return Math.min(MOST_USD, Math.max(LEAST_USD, students * USD_A_STUDENT[name]));
}

/** A trial our team gave an amount of its own isn't held by the others'. */
export function isInTrialsPot({ contentUsd, isTrial }: PlanTerms): boolean {
  return isTrial && contentUsd === null;
}

/** What one plan may have written: a trial in all of its days, any other in the last 12 months. */
export function getPlanLimit({ now, terms }: { now: Date; terms: PlanTerms }): ContentLimit {
  const { contentUsd, isTrial, subscriptionId } = terms;
  const yearAgo = new Date(now);
  yearAgo.setUTCFullYear(now.getUTCFullYear() - 1);

  return {
    limitUsd: contentUsd ?? (isTrial ? TRIAL_USD : getUsualUsd(terms)),
    opensAt: null,
    since: isTrial ? null : yearAgo,
    where: { subscriptionId },
  };
}

export function getTrialsPot(now: Date): ContentLimit {
  return getPot({ limitUsd: TRIALS_MONTH_USD, now, payer: "trial" });
}

/** The pot of teachers with no plan, and one person's part of it, whichever of their schools they ask from. */
export function getAloneLimits({
  now,
  organizationIds,
}: {
  now: Date;
  organizationIds: readonly string[];
}): ContentLimit[] {
  return [
    getPot({ limitUsd: ALONE_MONTH_USD, now, payer: "alone" }),
    getPot({ limitUsd: ALONE_TEACHER_USD, now, organizationIds, payer: "alone" }),
  ];
}
