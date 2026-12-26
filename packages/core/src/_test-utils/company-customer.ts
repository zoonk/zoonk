import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";

/** A company Stripe knows, with no plan yet. */
export async function companyCustomerFixture() {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const customer = `cus_${organizationId}`;

  await db
    .update(tables.organizations)
    .set({ stripeCustomerId: customer })
    .where(eq(tables.organizations.id, organizationId));

  return { customer, organizationId, owner };
}
