import { randomUUID } from "node:crypto";
import { db } from "@zoonk/db";
import { chargeHold } from "../../brands/billing/charges";
import { holdForCompany } from "../money/hold-for-company";

export async function chargeAi(organizationId: string, micros: number) {
  await db.transaction(async (tx) => {
    const held = await holdForCompany(tx, { id: randomUUID(), organizationId, what: "chat" });

    if (held.status !== "held") {
      throw new Error(`Refused: ${held.status}`);
    }

    await chargeHold(tx, {
      holdId: held.holdId,
      kind: "ai",
      micros,
      occurredAt: new Date(),
      sourceKey: randomUUID(),
    });
  });
}
