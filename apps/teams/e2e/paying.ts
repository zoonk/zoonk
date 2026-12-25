import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { db } from "../../../packages/db/src/index";

const DAYS_IN = 10;
const DAYS_LEFT = 20;

/** The company's card went through, which only Stripe can say. */
export async function startPaying(company: string): Promise<void> {
  const { id } = foundRow(
    await db.query.organizations.findFirst({
      columns: { id: true },
      where: { kind: "teams", name: company },
    }),
  );

  await db
    .insert(tables.subscriptions)
    .values({
      periodEnd: new Date(Date.now() + DAYS_LEFT * MS_PER_DAY),
      periodStart: new Date(Date.now() - DAYS_IN * MS_PER_DAY),
      plan: "teams",
      provider: "stripe",
      referenceId: id,
      status: "active",
      stripeSubscriptionId: `sub_${randomUUID()}`,
    });
}
