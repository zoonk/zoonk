import "server-only";
import { type ContractDraft, getYearEnd } from "@/components/contracts/contract-draft";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { type Contract, pickContract } from "@zoonk/core/contracts/contract";
import { getDayAfter } from "@zoonk/core/contracts/contract-needs";
import { type ContractFacts } from "@zoonk/core/contracts/contract-terms";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";

/** This close to its end, a new plan is the next one and not a change to this one. */
const RENEWAL_DAYS = 90;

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

/** The day after the one it has, when that's near, and else the first one a new plan can have. */
function getStart(
  running: Contract | null,
  { firstStart, today }: Pick<TeamsCustomerDetail, "firstStart" | "today">,
): string {
  const after = running && getDayAfter(running);

  if (!running?.endsOn || !after) {
    return firstStart;
  }

  const left = daysBetweenIsoDays({ from: today, to: toIsoDay(running.endsOn) });
  return left >= 0 && left <= RENEWAL_DAYS && after > firstStart ? after : firstStart;
}

/** The order and the file are the other contract's. */
function toNextFacts(contract: Contract | null): ContractFacts {
  return contract
    ? { ...toFacts(contract), fileName: null, fileUrl: null, orderNumber: null }
    : NO_FACTS;
}

export function toDraft({
  company,
  contracts,
  firstStart,
  people,
  today,
}: TeamsCustomerDetail): ContractDraft {
  const current = pickContract(contracts);
  const running = current?.state === "agreed" ? current : null;
  const request = contracts.find(({ state }) => state === "asked");
  const startsOn = getStart(running, { firstStart, today });
  const currency = getBillCurrency(company.country);

  return {
    ai: { inside: running?.aiInside ?? false, upTo: running?.aiInsideUpTo ?? null },
    amount: running ? running.price : TEAM_PRICES[currency].person,
    coveredIds: [],
    currency: currency.toUpperCase(),
    endsOn: getYearEnd(startsOn),
    facts: toNextFacts(request ?? current),
    payEveryMonths: running?.payEveryMonths ?? 1,
    payHow: running?.payHow ?? "bankTransfer",
    people: running?.people ?? people,
    plan: "teams",
    startsOn,
    unit: running?.priceUnit ?? "personMonth",
  };
}
