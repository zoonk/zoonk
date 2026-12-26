import { type CompanyFact } from "./requirement-contract";

type Amount = { amount: number; from: string };

/** Amounts a law moves every so often, each with the day it starts. The next one joins once it's published. */
const AMOUNTS: Partial<Record<CompanyFact, readonly Amount[]>> = {
  /** Dollars a year: https://cppa.ca.gov/regulations/cpi_adjustment */
  coveredByCcpa: [
    { amount: 26_625_000, from: "2025-01-01" },
    { amount: 28_488_750, from: "2027-01-01" },
  ],
};

/** The one that holds that day, for a question that names it. */
export function getAmount(fact: CompanyFact, day: string): number | null {
  return AMOUNTS[fact]?.findLast(({ from }) => from <= day)?.amount ?? null;
}
