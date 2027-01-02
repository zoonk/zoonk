import "server-only";
import { isNearEnd, toNextFacts } from "@/components/contracts/contract-contact";
import { type ContractDraft, getYearEnd } from "@/components/contracts/contract-draft";
import { type Contract } from "@zoonk/core/contracts/contract";
import { getDayAfter } from "@zoonk/core/contracts/contract-needs";
import { readProposal } from "@zoonk/core/contracts/contract-proposal";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { getContentCurrency } from "@zoonk/utils/countries";

function getStart(running: Contract | null, today: string): string {
  const endsOn = running?.stopsOn;

  if (!endsOn) {
    return today;
  }

  return isNearEnd(endsOn, today) ? (getDayAfter({ endsOn }) ?? today) : today;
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
function findContact(contracts: readonly Contract[], current: Contract | null) {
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
