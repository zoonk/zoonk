import {
  type ContractProduct,
  type OrganizationContract,
  db,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { TEST_AI_PRICE } from "@zoonk/testing/fixtures/subscriptions";
import { MICROS_PER_DOLLAR } from "../brands/billing/_utils/bill-amounts";
import { CONTRACT_PLANS, type ContractPlan } from "../contracts/contract-terms";

const FAR_OFF = new Date("2099-01-08");
const LONG_AGO = new Date("2020-01-01");

/** A plan our team agreed on, running since long ago unless it says something else. */
export async function contractFixture({
  organizationId,
  product = "teams",
  plan = CONTRACT_PLANS[product][0],
  ...agreed
}: Partial<OrganizationContract> & {
  organizationId: string;
  plan?: ContractPlan;
  product?: ContractProduct;
}): Promise<OrganizationContract & { subscriptionId: string }> {
  const { id: subscriptionId } = foundRow(
    await db
      .insert(tables.subscriptions)
      .values({
        aiPriceMicros: TEST_AI_PRICE * MICROS_PER_DOLLAR,
        plan,
        provider: "zoonk",
        referenceId: organizationId,
        status: "active",
      })
      .returning(),
  );

  const contract = foundRow(
    await db
      .insert(tables.organizationContracts)
      .values({
        currency: "USD",
        endsOn: FAR_OFF,
        organizationId,
        product,
        startsOn: LONG_AGO,
        state: "agreed",
        subscriptionId,
        ...agreed,
      })
      .returning(),
  );

  return { ...contract, subscriptionId };
}

/** Our team ended it long ago, or didn't after all. */
export async function endContracts(organizationId: string, isOver = true): Promise<void> {
  await db
    .update(tables.organizationContracts)
    .set({ endedOn: isOver ? LONG_AGO : null })
    .where(matching.organizationContracts({ organizationId }));
}
