import { type BrandOpening } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";

export type OpeningFacts = Pick<
  BrandOpening,
  | "closesOn"
  | "employment"
  | "pay"
  | "payCurrency"
  | "payMax"
  | "payMin"
  | "payPeriod"
  | "postedOn"
  | "workMode"
>;

export const NO_FACTS: OpeningFacts = {
  closesOn: null,
  employment: null,
  pay: null,
  payCurrency: null,
  payMax: null,
  payMin: null,
  payPeriod: null,
  postedOn: null,
  workMode: null,
};

const PAY = ["pay", "payCurrency", "payMax", "payMin", "payPeriod"] as const;

/** `facts` where they say something, else what's known already. The pay is one fact. */
export function fillFacts({
  facts,
  known,
}: {
  facts: OpeningFacts;
  known: OpeningFacts;
}): OpeningFacts {
  const pay = PAY.some((field) => facts[field] !== null) ? facts : known;

  return {
    closesOn: facts.closesOn ?? known.closesOn,
    employment: facts.employment ?? known.employment,
    pay: pay.pay,
    payCurrency: pay.payCurrency,
    payMax: pay.payMax,
    payMin: pay.payMin,
    payPeriod: pay.payPeriod,
    postedOn: facts.postedOn ?? known.postedOn,
    workMode: facts.workMode ?? known.workMode,
  };
}

/** The last place on Earth where a day ends is 12 hours behind UTC. */
const LAST_ZONE_MS = 12 * MS_PER_HOUR;

/** Over everywhere, so nobody loses a day they still had. */
export function getLastOverDay(now: Date): string {
  return new Date(now.getTime() - LAST_ZONE_MS - 24 * MS_PER_HOUR).toISOString().slice(0, 10);
}

export function isPastDay({ day, now }: { day: string | null; now: Date }): boolean {
  return day !== null && day <= getLastOverDay(now);
}
