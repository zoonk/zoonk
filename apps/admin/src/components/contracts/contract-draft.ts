import { type ContractFacts, type ContractPlan } from "@zoonk/core/contracts/contract-terms";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type AttachedFile } from "./contract-file-field";
import { parseAmount, writeAmount } from "./contract-money";

const YEAR_LENGTH = "YYYY".length;
const ALL_AT_ONCE = "once";

type PriceUnit = "everyone" | "personMonth";

export type ContractDraft = {
  /** Left out for a product whose AI isn't sold apart. */
  ai?: { inside: boolean; upTo: number | null };
  amount: number | null;
  coveredIds: string[];
  currency: string;
  endsOn: string;
  facts: ContractFacts;
  payEveryMonths: number | null;
  payHow: string;
  people: number | null;
  plan: ContractPlan;
  startsOn: string;
  /** Left out, one amount for everybody. */
  unit?: PriceUnit;
};

export type TypedContract = {
  aiInside: boolean | null;
  aiUpTo: string;
  coveredIds: string[];
  currency: string;
  endsOn: string;
  file: AttachedFile | null;
  orderNumber: string;
  payEvery: string;
  payHow: string;
  people: string;
  plan: ContractPlan;
  price: string;
  startsOn: string;
  unit: PriceUnit;
};

export function getYearEnd(startsOn: string): string {
  const year = Number(startsOn.slice(0, YEAR_LENGTH)) + 1;
  const next = `${year}${startsOn.slice(YEAR_LENGTH)}`.replace("-02-29", "-03-01");
  return addIsoDays({ day: next, days: -1 });
}

export function toPayEvery(months: number | null): string {
  return months === null ? ALL_AT_ONCE : String(months);
}

export function toTyped({
  ai,
  amount,
  currency,
  facts,
  payEveryMonths,
  people,
  unit = "everyone",
  ...draft
}: ContractDraft) {
  return {
    ...draft,
    aiInside: ai?.inside ?? null,
    aiUpTo: ai?.upTo ? writeAmount(ai.upTo, currency) : "",
    currency,
    file: null,
    orderNumber: facts.orderNumber ?? "",
    payEvery: toPayEvery(payEveryMonths),
    people: people === null ? "" : String(people),
    price: amount === null ? "" : writeAmount(amount, currency),
    unit,
  } satisfies TypedContract;
}

export function isTrial({ price }: TypedContract): boolean {
  return price.trim() === "";
}

export function getPriceEach({ currency, people, price, unit }: TypedContract): number | null {
  if (unit === "personMonth") {
    return null;
  }

  const amount = parseAmount(price, currency);
  return amount !== null && Number(people) > 0 ? Math.round(amount / Number(people)) : null;
}

export function getMonthPrice({ currency, people, price, unit }: TypedContract): number | null {
  const amount = parseAmount(price, currency);

  return unit === "personMonth" && amount !== null && Number(people) > 0
    ? amount * Number(people)
    : null;
}

/** Null when it isn't asked, `undefined` while the amount isn't one. */
function toAi({ aiInside, aiUpTo, currency }: TypedContract) {
  if (aiInside === null) {
    return null;
  }

  const upTo = aiInside ? parseAmount(aiUpTo, currency) : null;
  return aiInside && upTo === null ? undefined : { inside: aiInside, upTo };
}

export function toContractInput({
  facts,
  requestId,
  stops,
  typed,
}: {
  facts: ContractFacts;
  requestId: string | null;
  stops: readonly string[];
  typed: TypedContract;
}) {
  const {
    coveredIds,
    currency,
    endsOn,
    file,
    orderNumber,
    payEvery,
    payHow,
    people,
    plan,
    startsOn,
  } = typed;

  const amount = parseAmount(typed.price, currency);
  const ai = toAi(typed);

  if (ai === undefined || (amount === null && !isTrial(typed))) {
    return null;
  }

  return {
    coveredIds,
    facts: {
      ...facts,
      fileName: file?.fileName ?? null,
      fileUrl: file?.fileUrl ?? null,
      orderNumber: orderNumber || null,
    },
    requestId,
    stops,
    terms: {
      ai,
      endsOn,
      people: Number(people),
      plan,
      price: amount && {
        amount,
        currency,
        payEveryMonths: payEvery === ALL_AT_ONCE ? null : Number(payEvery),
        payHow,
        unit: typed.unit,
      },
      startsOn,
    },
  };
}
