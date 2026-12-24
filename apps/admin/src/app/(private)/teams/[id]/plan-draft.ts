import "server-only";
import { type ContractDraft, getYearEnd } from "@/components/contracts/contract-draft";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { getDayAfter } from "@zoonk/core/contracts/contract-needs";
import { type ContractFacts } from "@zoonk/core/contracts/contract-terms";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { daysBetweenIsoDays } from "@zoonk/utils/calendar-day";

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

export function toFacts(contract: ShownContract): ContractFacts {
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

function toIsoDay(day: Date): string {
  return day.toISOString().slice(0, "YYYY-MM-DD".length);
}

function getStart(running: ShownContract | null, today: string): string {
  if (!running?.endsOn) {
    return today;
  }

  const left = daysBetweenIsoDays({ from: today, to: toIsoDay(running.endsOn) });
  return left >= 0 && left <= RENEWAL_DAYS ? (getDayAfter(running) ?? today) : today;
}

/** Who to call and what to remember goes on. The order and the file are the other contract's. */
function toNextFacts(contract: ShownContract | null): ContractFacts {
  return contract
    ? { ...toFacts(contract), fileName: null, fileUrl: null, orderNumber: null }
    : NO_FACTS;
}

/** What the plan form opens with: what they have, for the year that comes, or who asked to talk. */
export function toDraft({
  company,
  contracts,
  currentId,
  people,
  today,
}: TeamsCustomerDetail): ContractDraft {
  const current = contracts.find(({ id }) => id === currentId) ?? null;
  const running = current?.state === "agreed" ? current : null;
  const request = contracts.find(({ state }) => state === "asked");
  const startsOn = getStart(running, today);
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
