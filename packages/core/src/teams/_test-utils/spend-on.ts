import { randomUUID } from "node:crypto";
import { db } from "@zoonk/db";
import { getBillPeriod, listCharges } from "../../_test-utils/company-learner";
import { chargeHold } from "../../brands/billing/charges";

/** One call of an AI that carries this hold. */
export function spendOn(holdId: string, micros: number): Promise<void> {
  return db.transaction((tx) =>
    chargeHold(tx, { holdId, kind: "ai", micros, occurredAt: new Date(), sourceKey: randomUUID() }),
  );
}

/** Each line of its bill, and what's still set aside. */
export async function readPaid(organizationId: string) {
  const [charges, { reservedMicros }] = await Promise.all([
    listCharges(organizationId),
    getBillPeriod(organizationId),
  ]);

  return {
    lines: charges.map(({ amountMicros }) => Number(amountMicros)),
    reserved: Number(reservedMicros),
  };
}
