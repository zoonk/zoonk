import "server-only";
import { type ContractDraft, getYearEnd } from "@/components/contracts/contract-draft";
import { getDayAfter } from "@zoonk/core/contracts/contract-needs";
import { readProposal } from "@zoonk/core/contracts/contract-proposal";
import { type ContractFacts } from "@zoonk/core/contracts/contract-terms";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { daysBetweenIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { getContentCurrency } from "@zoonk/utils/countries";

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

/** What was written in the command line, over what the form would open with. */
export function withProposal(draft: ContractDraft, written: string | undefined): ContractDraft {
  const proposal = written ? readProposal(written) : null;

  if (!proposal) {
    return draft;
  }

  const { coveredIds, orderNumber, terms } = proposal;
  const { endsOn, people, plan, price, startsOn } = terms;

  return {
    ...draft,
    amount: price?.amount ?? null,
    coveredIds,
    currency: price?.currency ?? draft.currency,
    endsOn,
    facts: { ...draft.facts, orderNumber },
    payEveryMonths: price ? price.payEveryMonths : draft.payEveryMonths,
    payHow: price?.payHow ?? draft.payHow,
    people,
    plan: plan === "school" ? "school" : "schoolAndLessons",
    startsOn,
  };
}

/** Who asked to talk, or whoever we last knew there. */
function findContact(contracts: readonly ShownContract[], current: ShownContract | null) {
  const request = contracts.find(({ state }) => state === "asked");
  return request ?? current ?? contracts[0] ?? null;
}

/** What they paid in before, or else their country's. */
function getCurrency({ contracts, school }: Pick<SchoolCustomerDetail, "contracts" | "school">) {
  const paid = contracts.find(({ currency, price }) => currency && price !== null);
  return (paid?.currency ?? getContentCurrency(school.place.slice(0, 2)) ?? "USD").toUpperCase();
}

/** What the plan form opens with: what they have, for the year that comes, or who asked to talk. */
export function toDraft({
  contracts,
  currentId,
  school,
  students,
  today,
}: SchoolCustomerDetail): ContractDraft {
  const current = contracts.find(({ id }) => id === currentId) ?? null;
  const running = current?.state === "agreed" ? current : null;
  const startsOn = getStart(running, today);

  return {
    amount: running?.price ?? null,
    coveredIds: running?.coveredIds ?? [],
    currency: running?.currency ?? getCurrency({ contracts, school }),
    endsOn: getYearEnd(startsOn),
    facts: toNextFacts(findContact(contracts, current)),
    payEveryMonths: running?.payEveryMonths ?? 1,
    payHow: running?.payHow ?? "bankTransfer",
    people: running?.people ?? students,
    plan: running?.plan === "school" ? "school" : "schoolAndLessons",
    startsOn,
  };
}
