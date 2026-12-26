import { type ContractFacts, type ContractPlan } from "@zoonk/core/contracts/contract-terms";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type AttachedFile } from "./contract-file-field";
import { parseAmount, writeAmount } from "./contract-money";

const YEAR_LENGTH = "YYYY".length;
const ALL_AT_ONCE = "once";

/** What the form opens with: a request's contact, a plan's own terms to change, or nothing yet. */
export type ContractDraft = {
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
};

/** The same as it's being typed. */
export type TypedContract = {
  /** Null for all of them, which isn't the same as none picked yet. */
  coveredIds: string[] | null;
  currency: string;
  endsOn: string;
  file: AttachedFile | null;
  orderNumber: string;
  /** Months, or all at once. */
  payEvery: string;
  payHow: string;
  people: string;
  plan: ContractPlan;
  price: string;
  startsOn: string;
};

/** A year that ends the day before it would start again. */
export function getYearEnd(startsOn: string): string {
  const year = Number(startsOn.slice(0, YEAR_LENGTH)) + 1;
  const next = `${year}${startsOn.slice(YEAR_LENGTH)}`.replace("-02-29", "-03-01");
  return addIsoDays({ day: next, days: -1 });
}

export function toPayEvery(months: number | null): string {
  return months === null ? ALL_AT_ONCE : String(months);
}

export function toTyped({
  amount,
  coveredIds,
  currency,
  facts,
  payEveryMonths,
  people,
  ...draft
}: ContractDraft) {
  return {
    ...draft,
    coveredIds: coveredIds.length > 0 ? coveredIds : null,
    currency,
    file: null,
    orderNumber: facts.orderNumber ?? "",
    payEvery: toPayEvery(payEveryMonths),
    people: people === null ? "" : String(people),
    price: amount === null ? "" : writeAmount(amount, currency),
  } satisfies TypedContract;
}

export function isTrial({ price }: TypedContract): boolean {
  return price.trim() === "";
}

/** The price for one of them, worked out as staff type. */
export function getPriceEach({ currency, people, price }: TypedContract): number | null {
  const amount = parseAmount(price, currency);
  return amount !== null && Number(people) > 0 ? Math.round(amount / Number(people)) : null;
}

/** "Only some" with none of them picked, which would cover nobody. */
export function coversNone({ coveredIds }: TypedContract): boolean {
  return coveredIds?.length === 0;
}

/** What core reads, or null while the price isn't an amount or it covers nobody. Core's empty list is all of them. */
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

  if (coversNone(typed) || (amount === null && !isTrial(typed))) {
    return null;
  }

  return {
    coveredIds: coveredIds ?? [],
    facts: {
      ...facts,
      fileName: file?.fileName ?? null,
      fileUrl: file?.fileUrl ?? null,
      orderNumber: orderNumber || null,
    },
    requestId,
    stops,
    terms: {
      endsOn,
      people: Number(people),
      plan,
      price: amount && {
        amount,
        currency,
        payEveryMonths: payEvery === ALL_AT_ONCE ? null : Number(payEvery),
        payHow,
        unit: "everyone",
      },
      startsOn,
    },
  };
}
