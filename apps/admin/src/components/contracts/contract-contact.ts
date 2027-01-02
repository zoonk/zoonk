import "server-only";
import { type Contract } from "@zoonk/core/contracts/contract";
import { type ContractFacts } from "@zoonk/core/contracts/contract-terms";
import { daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";

/** This close to its end, a new plan is the next one and not a change to this one. */
const RENEWAL_DAYS = 90;

export function isNearEnd(endsOn: Date, today: string): boolean {
  const left = daysBetweenIsoDays({ from: today, to: toIsoDay(endsOn) });
  return left >= 0 && left <= RENEWAL_DAYS;
}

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

export function toFacts(contract: Contract): ContractFacts {
  const {
    contactEmail,
    contactName,
    contactPhone,
    contactRole,
    fileName,
    fileUrl,
    notes,
    orderNumber,
  } = contract;

  return {
    contactEmail,
    contactName,
    contactPhone,
    contactRole,
    fileName,
    fileUrl,
    notes,
    orderNumber,
  };
}

/** The order and the file are the other contract's. */
export function toNextFacts(contract: Contract | null): ContractFacts {
  return contract
    ? { ...toFacts(contract), fileName: null, fileUrl: null, orderNumber: null }
    : NO_FACTS;
}
