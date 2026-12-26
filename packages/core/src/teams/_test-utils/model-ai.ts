import { listMonths } from "./model-calendar";
import { type ModelCard, type ModelContract, findMonthOf } from "./model-plans";

type Plan = ModelCard | ModelContract;

const HUNDREDTHS = 100;

/** Our rates have two decimals, so cents turned by one have no more either. */
const toHundredths = (cents: number) => Math.round(cents * HUNDREDTHS) / HUNDREDTHS;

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

/** Cents of a dollar on the month a plan is in, turned into the company's own, and never more than `most` of those. */
export function addAi(
  plan: Plan | null,
  { cents, most, today, usdRate }: { cents: number; most: number; today: string; usdRate: number },
): number {
  const index = plan && findMonthOf(plan, today);

  if (!plan || index === null) {
    return 0;
  }

  const added = Math.min(cents * openMonth(plan, { index, usdRate }), most);
  plan.aiUsed.set(index, toHundredths((plan.aiUsed.get(index) ?? 0) + added));
  return added;
}
