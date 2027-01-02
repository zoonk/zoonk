import { db, eq, tables } from "@zoonk/db";

/** The company as Stripe knows it once somebody went to pay. */
export async function nameCustomer(organizationId: string): Promise<string> {
  const customer = `cus_${organizationId}`;

  await db
    .update(tables.organizations)
    .set({ stripeCustomerId: customer })
    .where(eq(tables.organizations.id, organizationId));

  return customer;
}
