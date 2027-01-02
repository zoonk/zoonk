import "server-only";
import { isNearEnd, toNextFacts } from "@/components/contracts/contract-contact";
import { type ContractDraft, getYearEnd } from "@/components/contracts/contract-draft";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { type Contract, pickContract } from "@zoonk/core/contracts/contract";
import { getDayAfter } from "@zoonk/core/contracts/contract-needs";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";

/** The day after the one it has, when that's near, and else the first one a new plan can have. */
function getStart(
  running: Contract | null,
  { firstStart, today }: Pick<TeamsCustomerDetail, "firstStart" | "today">,
): string {
  const after = running && getDayAfter(running);

  if (!running?.endsOn || !after) {
    return firstStart;
  }

  return isNearEnd(running.endsOn, today) && after > firstStart ? after : firstStart;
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
  const { currency } = company;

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
