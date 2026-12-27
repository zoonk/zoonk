import { type ContentLimit, getPot } from "../../library/official-units/claim-writing";
import { type SchoolPlanName } from "../plans/school-plan";

/** A month's, for every teacher with no plan together, and the most of it one of them takes. */
const ALONE_MONTH_USD = 25;
const ALONE_TEACHER_USD = 3;
/** A month's, for every trial together: anybody can open one, and another. */
const TRIALS_MONTH_USD = 150;
/** For one trial, which is enough for the first unit of a couple of classes. */
const TRIAL_USD = 30;

/**
 * Each new class and lesson is everyone's from then on, so what a school pays covers more than its own. A year's is
 * about a quarter of what its students pay.
 */
const YEAR_USD_A_STUDENT = { school: 3, schoolAndLessons: 10 } as const satisfies Record<
  SchoolPlanName,
  number
>;

/**
 * The most of it that goes in one month paid by card, so a school that leaves after one never had more written
 * than it paid, in the country that pays the least.
 */
const MONTH_USD_A_STUDENT = { school: 0.35, schoolAndLessons: 1.4 } as const satisfies Record<
  SchoolPlanName,
  number
>;

const MONTHS_A_YEAR = 12;
/** What a teacher with no plan gets. */
const LEAST_YEAR_USD = ALONE_TEACHER_USD * MONTHS_A_YEAR;
/** Past a whole country's curriculum, so nothing honest needs more. */
const MOST_YEAR_USD = 5000;

/** What a plan says about how much it may have written. */
export type PlanTerms = {
  /** The month of a plan paid by card. Null for one our team gave, whose every day was agreed, or for a trial. */
  cardMonth: { endsAt: Date; startsAt: Date } | null;
  /** What our team set for this one. Null for the usual amount. */
  contentUsd: number | null;
  isTrial: boolean;
  name: SchoolPlanName;
  /** The students it was agreed for, or paid for this month. */
  students: number;
  subscriptionId: string;
};

function getYearUsd({ name, students }: Pick<PlanTerms, "name" | "students">): number {
  return Math.min(MOST_YEAR_USD, Math.max(LEAST_YEAR_USD, students * YEAR_USD_A_STUDENT[name]));
}

function getMonthUsd({ name, students }: Pick<PlanTerms, "name" | "students">): number {
  return students * MONTH_USD_A_STUDENT[name];
}

/**
 * A few students, or none while its card hasn't paid the month, come to less than a teacher with no plan gets, so
 * the school gets the same as that teacher.
 */
export function getsLessThanAlone(terms: PlanTerms): boolean {
  return terms.cardMonth !== null && getMonthUsd(terms) < ALONE_TEACHER_USD;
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
    limitUsd: contentUsd ?? (isTrial ? TRIAL_USD : getYearUsd(terms)),
    opensAt: null,
    since: isTrial ? null : yearAgo,
    where: { subscriptionId },
  };
}

/** What a plan paid by card may have written before its next bill. None for any other. */
export function getCardMonthLimits({
  cardMonth,
  subscriptionId,
  ...size
}: PlanTerms): ContentLimit[] {
  return cardMonth
    ? [
        {
          limitUsd: getMonthUsd(size),
          opensAt: cardMonth.endsAt,
          since: cardMonth.startsAt,
          where: { subscriptionId },
        },
      ]
    : [];
}

/** A lesson from one teacher's file is nobody else's, so it takes only this part of what's for new ones. */
const OWN_LESSONS_SHARE = 0.25;

/** What the private lessons of one plan may cost: in a month, or in all the days of a trial. */
export function getOwnLessonsLimit({ now, terms }: { now: Date; terms: PlanTerms }): ContentLimit {
  const { cardMonth, contentUsd, isTrial, subscriptionId } = terms;
  const month = getPot({ limitUsd: 0, now, payer: "contract" });
  const usualUsd = isTrial ? TRIAL_USD : getMonthUsd(terms);
  // An amount our team set is for a trial's days, or for 12 months.
  const setUsd = contentUsd === null ? null : contentUsd / (isTrial ? 1 : MONTHS_A_YEAR);

  return {
    limitUsd: (setUsd ?? usualUsd) * OWN_LESSONS_SHARE,
    opensAt: isTrial ? null : (cardMonth?.endsAt ?? month.opensAt),
    since: isTrial ? null : (cardMonth?.startsAt ?? month.since),
    where: { piece: "ownLesson", subscriptionId },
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
