import "server-only";
import { type ContractProduct, type TransactionClient } from "@zoonk/db";
import { addIsoDays, getIsoDay, latest } from "@zoonk/utils/calendar-day";
import { lockPlanDays } from "./claim-plan-days";
import { type AgreedRun } from "./contract-runs";
import { readAgreedPlans } from "./find-plans";
import { type PlanFamily, coverTheSame } from "./plan-days";
import { shortenContract } from "./shorten-contract";

/** Whether days that were agreed for one are the other's too. One that never starts has none. */
function shareDays(a: AgreedRun, b: AgreedRun): boolean {
  const from = latest(a.startsAt, b.startsAt);
  return [a, b].every(({ untilAt }) => untilAt === null || from < untilAt);
}

/**
 * A contract that began takes the place of those agreed before it for the same days, for good: they end the day
 * before it, or never start, and what was agreed for later is no longer asked for. Until then they're as they were
 * agreed, and `listRuns` says where they stop for now. Run it before anything else changes a customer's contracts,
 * so what already began can't be undone by what comes next. Settled ones stay as they are.
 */
export async function settleContracts(
  tx: TransactionClient,
  {
    family,
    now,
    product,
    timeZone,
  }: { family: PlanFamily; now: Date; product: ContractProduct; timeZone: string },
): Promise<void> {
  await lockPlanDays(tx, { headId: family.headId, product });
  const { agreed, runs } = await readAgreedPlans({ db: tx, family, product });

  const replaced = runs
    .filter(({ startsAt }) => startsAt <= now)
    .flatMap(({ plan }) =>
      agreed
        .filter(
          (older) =>
            older.contract &&
            older.id < plan.id &&
            shareDays(older, plan) &&
            coverTheSame(plan.held, older.held, family),
        )
        .map(({ id }) => ({ by: plan, id })),
    );

  for (const { by, id } of replaced) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await shortenContract({
      lastDay: addIsoDays({ day: getIsoDay({ now: by.startsAt, timeZone }), days: -1 }),
      staffId: by.contract?.givenById ?? null,
      subscriptionId: id,
      timeZone,
      tx,
      why: null,
    });
  }
}
