import { type ContractInput } from "../contracts/contract-terms";

type Agreed = Omit<Partial<ContractInput>, "terms"> & { terms?: Partial<ContractInput["terms"]> };

/** What somebody in Brazil agreed with our team, for a year far ahead unless its terms say otherwise. */
export function agreed({ terms, ...input }: Agreed = {}): ContractInput {
  return {
    coveredIds: [],
    facts: {
      contactEmail: null,
      contactName: "Rute Paiva",
      contactPhone: null,
      contactRole: null,
      fileName: null,
      fileUrl: null,
      notes: null,
      orderNumber: null,
    },
    requestId: null,
    stops: [],
    terms: {
      ai: null,
      endsOn: "2098-01-31",
      people: 900,
      plan: "schoolAndLessons",
      price: {
        amount: 1_200_000,
        currency: "BRL",
        payEveryMonths: 1,
        payHow: "bankTransfer",
        unit: "everyone",
      },
      startsOn: "2097-02-01",
      ...terms,
    },
    ...input,
  };
}
