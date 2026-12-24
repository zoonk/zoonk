import { type OrganizationContract } from "@zoonk/db";

/** A month's, for every teacher with no plan together. */
export const ALONE_MONTH_USD = 25;
/** The most of it one teacher takes. */
export const ALONE_TEACHER_USD = 3;
/** Enough for the first unit of a couple of classes. */
const TRIAL_USD = 30;
/** One grade of one subject, which the smallest school needs whole. */
const LEAST_CONTRACT_USD = 100;
const USD_A_STUDENT = 1;

type Contract = Pick<OrganizationContract, "contentUsd" | "people" | "price">;

/** The most a plan may have written, all of its days together. Our team changes it for one contract. */
export function getPlanLimit({
  contract,
  isTrial,
}: {
  /** Null for a plan paid by card. */
  contract: Contract | null;
  isTrial: boolean;
}): number {
  if (typeof contract?.contentUsd === "number") {
    return contract.contentUsd;
  }

  return isTrial
    ? TRIAL_USD
    : Math.max(LEAST_CONTRACT_USD, (contract?.people ?? 0) * USD_A_STUDENT);
}

/** When the pot has room again. */
export function getNextPotMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}
