import { expect } from "vitest";
import { total } from "./model-calendar";
import { type CardLine, listBills, listCardLines, listExpected, listReceived } from "./model-money";
import { type PlanModel } from "./plan-model";
import { type PlanWorld } from "./plan-world";

const nameLine = ({
  cents,
  from,
  kind = "",
  method,
  to,
}: Omit<CardLine, "kind"> & { kind?: string }) => `${from} – ${to} ${kind}: ${cents} on ${method}`;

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

  // Each line's days as well as its amount: which month it was for is written on the invoice.
  expect(card.map((line) => nameLine(line)).toSorted()).toStrictEqual(
    lines.map((line) => nameLine(line)).toSorted(),
  );

  expect(soFar).toStrictEqual([]);

  expect(total([...listBills(model), ...listReceived(model)].map(({ cents }) => cents))).toBe(
    total([...lines, ...rows].map(({ cents }) => cents)),
  );

  // What a contract ended is canceled in Stripe too, however late it answered.
  expect(world.fake.rows.subscriptions.filter((one) => one.ended_at === null)).toStrictEqual([]);
}
