import { expect } from "vitest";
import { total } from "./model-calendar";
import { listBills, listCardLines, listExpected, listReceived } from "./model-money";
import { type PlanModel } from "./plan-model";
import { type PlanWorld } from "./plan-world";

/** Once every plan is over: the card's invoices, the bills and the payments are one, and nothing is left to count. */
export async function expectAllAsked({
  model,
  world,
}: {
  model: PlanModel;
  world: PlanWorld;
}): Promise<void> {
  const { card } = await world.readAsked();
  const lines = listCardLines(model);
  const { rows, soFar } = listExpected(model);

  expect(card.toSorted((a, b) => a - b)).toStrictEqual(lines.toSorted((a, b) => a - b));
  expect(soFar).toStrictEqual([]);

  expect(total([...listBills(model), ...listReceived(model)].map(({ cents }) => cents))).toBe(
    total([...lines, ...rows.map(({ cents }) => cents)]),
  );

  // What a contract ended is canceled in Stripe too, however late it answered.
  expect(world.fake.rows.subscriptions.filter((one) => one.ended_at === null)).toStrictEqual([]);
}
