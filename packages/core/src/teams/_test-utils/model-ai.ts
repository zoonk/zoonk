import { listMonths } from "./model-calendar";
import { type ModelCard, type ModelContract, findMonthOf } from "./model-plans";

type Plan = ModelCard | ModelContract;

const MILLION = 1_000_000;

/** So adding many of them never leaves less than there is. */
const toExact = (cents: number) => Math.round(cents * MILLION) / MILLION;

/** Nobody is asked for a part of a cent. */
export const toWholeCents = (cents = 0) => Math.floor(cents);

/** A month keeps what a dollar was the day it opened. */
function openMonth(plan: Plan, { index, usdRate }: { index: number; usdRate: number }): number {
  plan.rates ??= new Map();
  const rate = plan.rates.get(index) ?? usdRate;
  plan.rates.set(index, rate);
  return rate;
}

/** Every month of these until that day's. */
export function openMonths(
  plans: readonly Plan[],
  { until, usdRate }: { until: string; usdRate: number },
): void {
  for (const plan of plans) {
    const bought = "bought" in plan ? plan.bought : undefined;

    for (const { index } of listMonths(plan.from, until, bought)) {
      openMonth(plan, { index, usdRate });
    }
  }
}

export function getAiUsed(plan: Plan | null, today: string): number {
  const index = plan && findMonthOf(plan, today);
  return plan && index !== null ? toWholeCents(plan.aiUsed.get(index)) : 0;
}

/** The same in cents of a dollar, as the AI costs it and a limit counts it. */
export function getAiDollars(plan: Plan | null, today: string): number {
  const index = plan && findMonthOf(plan, today);
  return plan && index !== null ? (plan.aiDollars?.get(index) ?? 0) : 0;
}

type Now = { today: string; usdRate: number };

/** What a dollar is in the month a plan is in now. Asking doesn't open it. */
export function getRate(plan: Plan | null, { today, usdRate }: Now): number {
  const index = plan && findMonthOf(plan, today);
  return (index === null ? undefined : plan?.rates?.get(index)) ?? usdRate;
}

/** What a chat may take, in cents of a dollar. */
const CHAT_CENTS = 10;

/** Its page says so a little before all of a limit is spent, once a chat has no room. */
export const isAlmostFull = (plan: Plan | null, limitCents: number, now: Now): boolean =>
  limitCents / getRate(plan, now) - getAiDollars(plan, now.today) < CHAT_CENTS;

/** Cents of a dollar on the month a plan is in, and what they come to in the company's own. True when it has one. */
export function addAi(
  plan: Plan | null,
  { cents, today, usdRate }: { cents: number; today: string; usdRate: number },
): boolean {
  const index = plan && findMonthOf(plan, today);

  if (!plan || index === null) {
    return false;
  }

  const rate = openMonth(plan, { index, usdRate });
  plan.aiDollars ??= new Map();
  plan.aiDollars.set(index, toExact((plan.aiDollars.get(index) ?? 0) + cents));
  plan.aiUsed.set(index, toExact((plan.aiUsed.get(index) ?? 0) + cents * rate));
  return true;
}
