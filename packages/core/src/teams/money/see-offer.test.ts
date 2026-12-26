import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runTeamsCapability } from "../access/run-teams-capability";
import { seeOffer } from "./see-offer";

function offerOf(world: TeamsWorld) {
  return world.as("maya", () =>
    runTeamsCapability({ capability: seeOffer, company: world.address, sent: {} }),
  );
}

describe("what one more person costs", () => {
  it("is the price its card pays, and nothing before it pays or with a contract", async () => {
    const world = await makeTeamsWorld({ isPaid: false });

    await expect(offerOf(world)).resolves.toMatchObject({ data: { cardCents: null } });

    const { id } = await startPaying(world, { country: "BR" });

    await db
      .update(tables.brandPeriods)
      .set({ personCents: 1500 })
      .where(eq(tables.brandPeriods.subscriptionId, id));

    await expect(offerOf(world)).resolves.toMatchObject({
      data: { cardCents: 1500, currency: "brl" },
    });

    await contractFixture({ organizationId: world.organizationId });

    await expect(offerOf(world)).resolves.toMatchObject({
      data: { cardCents: null, isContract: true },
    });
  });
});
