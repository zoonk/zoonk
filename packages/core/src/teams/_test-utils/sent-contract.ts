import {
  type ContractFacts,
  type ContractInput,
  type PAY_EVERY_MONTHS,
} from "../../contracts/contract-terms";

export const CONTRACT_CENTS = 400;

export type PayEvery = (typeof PAY_EVERY_MONTHS)[number] | null;

export type Agreed = {
  /** In cents each month, before more is owed. Null when all of it is on their bill. */
  aiInside?: number | null;
  every?: PayEvery;
  from: string;
  price?: number | null;
  to: string;
  unit?: "everyone" | "personMonth";
};

const NO_FACTS: ContractFacts = {
  contactEmail: null,
  contactName: null,
  contactPhone: null,
  contactRole: null,
  fileName: null,
  fileUrl: null,
  notes: null,
  orderNumber: null,
};

/** What our team sends from Admin's form. */
export function toSent({
  agreed: { aiInside = null, every = 1, from, price = CONTRACT_CENTS, to, unit = "personMonth" },
  currency,
  stops,
}: {
  agreed: Agreed;
  currency: string;
  stops: string[];
}): ContractInput {
  return {
    coveredIds: [],
    facts: NO_FACTS,
    requestId: null,
    stops,
    terms: {
      ai: price === null ? null : { inside: aiInside !== null, upTo: aiInside },
      endsOn: to,
      people: 2,
      plan: "teams",
      price:
        price === null
          ? null
          : {
              amount: price,
              currency: currency.toUpperCase(),
              payEveryMonths: every,
              payHow: "bankTransfer",
              unit,
            },
      startsOn: from,
    },
  };
}
