import { expect } from "vitest";
import { type Life } from "./life";
import { type LifeWorld } from "./life-world";

export type BillStep =
  | { isHeard: boolean; isWrittenOff: boolean; what: "Stripe can't charge a last bill" }
  | { isHeard: boolean; what: "a last bill is paid" };

type Of<What extends BillStep["what"]> = Extract<BillStep, { what: What }>;

/** The card is refused on what's asked for once its plan ended, and Stripe tries again, or gives up. */
export async function refuseBill(
  { owed, world }: Life,
  { isHeard, isWrittenOff }: Of<"Stripe can't charge a last bill">,
): Promise<void> {
  const bill = world.listLastBills().find(({ id }) => !owed.has(id));

  if (bill) {
    const status = isWrittenOff ? "uncollectible" : "open";
    await world.setBill(bill.id, { isHeard, state: { attempt_count: 1, status } });
    owed.set(bill.id, { isKnown: isHeard, months: bill.months });
  }
}

export async function payBill(
  { owed, world }: Life,
  { isHeard }: Of<"a last bill is paid">,
): Promise<void> {
  const [id] = [...owed].flatMap(([one, { isKnown }]) => (isKnown ? [one] : []));

  if (id) {
    await world.setBill(id, { isHeard, state: { status: "paid" } });
    owed.set(id, { isKnown: !isHeard, months: isHeard ? [] : (owed.get(id)?.months ?? []) });
    // Our next job finds one nobody told us was paid.
    world.paid.add(id);
  }
}

/** Our job asks about every bill of theirs. */
export function hearBills({ owed, world }: Life): void {
  for (const [id, { months }] of owed) {
    owed.set(id, { isKnown: true, months: world.paid.has(id) ? [] : months });
  }
}

/** Each month its owner still owes shows as one, and no other does. */
export async function checkOwed(
  { owed }: Life,
  { readBill }: Awaited<ReturnType<LifeWorld["readAs"]>>,
): Promise<void> {
  if (owed.size === 0) {
    return;
  }

  const { bills } = await readBill();
  const known = [...owed.values()].filter(({ isKnown }) => isKnown);

  expect({ owed: bills.filter(({ isUnpaid }) => isUnpaid).length }).toStrictEqual({
    owed: new Set(known.flatMap(({ months }) => months)).size,
  });
}
