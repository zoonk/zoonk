import "server-only";
import { type ContractProduct, type TransactionClient, db } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { type AgreedRun, listRuns, toAgreedRun } from "./contract-runs";
import { CONTRACT_PLANS } from "./contract-terms";
import {
  HELD_PLAN_FIELDS,
  type HeldPlan,
  type PlanFamily,
  coverTheSame,
  toHeldPlan,
} from "./plan-days";

type Asked = { db?: TransactionClient; family: PlanFamily; product: ContractProduct };

export type AgreedPlan = AgreedRun & {
  contract: { givenById: string | null } | null;
  held: HeldPlan;
};

async function readPlans({
  db: client = db,
  family,
  product,
}: Asked): Promise<{ agreed: AgreedPlan[]; cards: HeldPlan[] }> {
  const rows = await client.query.subscriptions.findMany({
    ...HELD_PLAN_FIELDS,
    orderBy: { periodStart: "desc" },
    where: {
      plan: { in: [...CONTRACT_PLANS[product]] },
      referenceId: { in: [...family.memberIds] },
    },
  });

  const plans = rows.flatMap((row) => {
    const held = toHeldPlan(row);
    return held ? [{ held, row }] : [];
  });

  return {
    agreed: plans.flatMap(({ held, row }) => {
      const run = row.provider === "zoonk" ? toAgreedRun(row) : null;
      return run ? [{ ...run, contract: row.contract, held }] : [];
    }),
    cards: plans.flatMap(({ held }) => (held.provider === "zoonk" ? [] : [held])),
  };
}

/** Every contract they ever had, and the ones that run or will, on the days they really do. */
export async function readAgreedPlans(asked: Asked) {
  const { agreed } = await readPlans(asked);
  const { family } = asked;
  return { agreed, runs: listRuns(agreed, (a, b) => coverTheSame(a.held, b.held, family)) };
}

/**
 * The plans that hold a customer's days. One that another takes the place of holds none from that one's first
 * day, though nothing is written on it before then.
 */
export async function readHeldPlans(asked: Asked): Promise<HeldPlan[]> {
  const { agreed, cards } = await readPlans(asked);
  const runs = listRuns(agreed, (a, b) => coverTheSame(a.held, b.held, asked.family));

  const contracts = runs.map(({ endsAt, plan: { held } }) => ({
    ...held,
    endsAt: held.endsAt && endsAt ? earliest(held.endsAt, endsAt) : held.endsAt,
  }));

  return [...cards, ...contracts].toSorted((a, b) => Number(b.startsAt) - Number(a.startsAt));
}
