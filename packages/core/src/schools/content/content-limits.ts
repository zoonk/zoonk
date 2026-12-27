import { type ContentLimit, getPot } from "../../library/official-units/claim-writing";
import { type SchoolPlanName } from "../plans/school-plan";

/**
 * What a trial may have written in all of its days: the first unit of about fifteen courses nobody had yet, and
 * everything it plans besides.
 */
const TRIAL_USD = 250;
/** A month's, for every trial together: anybody can open one, and another. */
const TRIALS_MONTH_USD = 2500;
/** Our team hears here, long before a trial, or all of them, has nothing left. */
const TELL_SHARE = 0.5;

/**
 * Each new class and lesson is everyone's from then on, so what a school pays covers more than its own. Past this in
 * 12 months, about a seventh of what its students pay, our team hears of it, and nothing stops.
 */
const YEAR_USD_A_STUDENT = 10;
/** The same for one month paid by card. */
const MONTH_USD_A_STUDENT = 1.4;
/** One course of a grade, which a school of any size may need whole. */
const LEAST_USUAL_USD = 100;

/**
 * The one stop for a plan that's paid, in a calendar month. A whole country's curriculum costs about this once, and
 * nothing is ever written twice, so only something broken gets here.
 */
const STOP_USD = 5000;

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

/** A trial our team gave an amount of its own isn't held by the others'. */
export function isInTrialsPot({ contentUsd, isTrial }: PlanTerms): boolean {
  return isTrial && contentUsd === null;
}

/** A month its card hasn't paid yet has what a trial has, so one that never pays costs no more than trying did. */
function getStop({ cardMonth, contentUsd, students }: PlanTerms): number {
  return cardMonth && students === 0 ? TRIAL_USD : Math.max(STOP_USD, contentUsd ?? 0);
}

/** Where a plan stops: a trial in all of its days, any other in a calendar month and far past honest use. */
export function getPlanLimit({ now, terms }: { now: Date; terms: PlanTerms }): ContentLimit {
  const { contentUsd, isTrial, subscriptionId } = terms;

  return {
    limitUsd: isTrial ? (contentUsd ?? TRIAL_USD) : getStop(terms),
    since: isTrial ? null : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    where: { subscriptionId },
  };
}

/** A lesson from one teacher's file is nobody else's, so it takes only this part of what's for new ones. */
const OWN_LESSONS_SHARE = 0.25;

/** What a trial's private lessons may cost in all of its days. A school that pays meets no limit it could see. */
export function listOwnLessonsLimits({
  contentUsd,
  isTrial,
  subscriptionId,
}: PlanTerms): ContentLimit[] {
  return isTrial
    ? [
        {
          limitUsd: (contentUsd ?? TRIAL_USD) * OWN_LESSONS_SHARE,
          since: null,
          where: { piece: "ownLesson", subscriptionId },
        },
      ]
    : [];
}

export function getTrialsPot(now: Date): ContentLimit {
  return getPot({ limitUsd: TRIALS_MONTH_USD, now, payer: "trial" });
}

/** What our team wants to hear of once it's passed. It stops nothing. */
export type ContentMark = ContentLimit & { of: "month" | "trial" | "trials" | "year" };

/** What a plan usually has written, or half of what a trial and all of them may. */
export function listMarks({ now, terms }: { now: Date; terms: PlanTerms }): ContentMark[] {
  const { cardMonth, contentUsd, isTrial, students, subscriptionId } = terms;
  const own = getPlanLimit({ now, terms });

  if (isTrial) {
    const pot = getTrialsPot(now);

    return [
      { ...own, limitUsd: own.limitUsd * TELL_SHARE, of: "trial" },
      ...(isInTrialsPot(terms)
        ? [{ ...pot, limitUsd: pot.limitUsd * TELL_SHARE, of: "trials" } as const]
        : []),
    ];
  }

  const yearAgo = new Date(now);
  yearAgo.setUTCFullYear(now.getUTCFullYear() - 1);
  const toUsual = (usd: number) => contentUsd ?? Math.max(LEAST_USUAL_USD, students * usd);

  return [
    {
      limitUsd: toUsual(YEAR_USD_A_STUDENT),
      of: "year",
      since: yearAgo,
      where: { subscriptionId },
    },
    ...(cardMonth
      ? [
          {
            limitUsd: toUsual(MONTH_USD_A_STUDENT),
            of: "month",
            since: cardMonth.startsAt,
            where: { subscriptionId },
          } as const,
        ]
      : []),
  ];
}
