import "server-only";
import { type BrandPeriod, type Subscription, type TransactionClient } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { CONTRACT_RUN_FIELDS, listContractRuns } from "../../../companies/money/contract-runs";
import { type Days } from "./people-days";
import { TEAMS_PLAN } from "./teams-plan";

const PLAN_FIELDS = {
  columns: { ...CONTRACT_RUN_FIELDS.columns, provider: true, referenceId: true },
} as const;

export type CompanyPlan = Pick<Subscription, keyof (typeof PLAN_FIELDS)["columns"]>;

export function listCompanyPlans(
  db: TransactionClient,
  organizationIds: readonly string[],
): Promise<CompanyPlan[]> {
  return db.query.subscriptions.findMany({
    ...PLAN_FIELDS,
    where: { plan: TEAMS_PLAN.name, referenceId: { in: [...organizationIds] } },
  });
}

type Period = Pick<BrandPeriod, "endsAt" | "organizationId" | "startsAt" | "subscriptionId">;

/** The last day on a card's own bill: the one it ended on, or the last of a month it finished. */
function getCardEnd({ endedAt, periodEnd }: CompanyPlan, toDay: (moment: Date) => Date) {
  if (!endedAt) {
    return null;
  }

  return periodEnd && endedAt >= periodEnd ? addDays(toDay(periodEnd), -1) : toDay(endedAt);
}

/**
 * A month and the days of it its plan is charged for. Every page, bill and payment counts from here, so each day
 * of a company is in one plan alone. A contract's first day is its own, whatever the card that paid before it did
 * that day, and a day a card already paid isn't on the next one's bill.
 */
export function getChargedDays({
  period,
  plans,
  timeZone,
}: {
  period: Period;
  plans: readonly CompanyPlan[];
  timeZone: string;
}): { charged: Days; month: Days } {
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });
  const month = { from: toDay(period.startsAt), to: addDays(toDay(period.endsAt), -1) };
  const own = plans.filter(({ referenceId }) => referenceId === period.organizationId);
  const plan = own.find(({ id }) => id === period.subscriptionId);
  const contracts = listContractRuns(own.filter(({ provider }) => provider === "zoonk"));

  if (plan?.provider !== "stripe") {
    const run = contracts.find(({ id }) => id === period.subscriptionId);
    // One taken back before its first day has none.
    const end = run ? run.endsAt : period.startsAt;
    const to = end ? earliest(month.to, addDays(toDay(end), -1)) : month.to;
    return { charged: { from: month.from, to }, month };
  }

  const end = getCardEnd(plan, toDay);

  const contract = contracts.find(
    ({ endsAt, startsAt }) =>
      (endsAt === null || endsAt > period.startsAt) && (!end || toDay(startsAt) <= end),
  );

  const paidByCards = own
    .filter(({ endedAt, id }) => id !== plan.id && endedAt && endedAt <= period.startsAt)
    .map((card) => (card.provider === "stripe" ? getCardEnd(card, toDay) : null))
    .filter((day) => day !== null);

  return {
    charged: {
      from: latest(month.from, ...paidByCards.map((day) => addDays(day, 1))),
      to: earliest(
        month.to,
        ...(end ? [end] : []),
        ...(contract ? [addDays(toDay(contract.startsAt), -1)] : []),
      ),
    },
    month,
  };
}
