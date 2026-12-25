import { db, foundRow } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, pressAsOwner, signInAs } from "../../_test-utils/brand-member";
import { type BrandActionInput } from "../approvals/brand-actions";
import { runBrandAction } from "../approvals/run-brand-action";
import { proposeBrandChanges } from "../changes/propose-brand-changes";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { stopPayingForApplicants } from "./pay-for-applicants";

const PAY: BrandActionInput = { input: {}, kind: "payForApplicants" };

async function hiringCompany({ pays = false }: { pays?: boolean } = {}) {
  const { organization, owner, site } = await brandSiteFixture({ site: { paysJobPrep: pays } });
  const organizationId = organization.id;

  const [admin, member] = await Promise.all([
    brandMemberFixture({ organizationId, role: "admin" }),
    brandMemberFixture({ organizationId, role: "member" }),
    subscriptionFixture({ plan: "brand", referenceId: organizationId }),
  ]);

  return { admin: admin.user, member: member.user, organizationId, owner, site };
}

async function readPays(organizationId: string) {
  const site = foundRow(await db.query.brandSites.findFirst({ where: { organizationId } }));
  return site.paysJobPrep;
}

describe("who decides that a company pays for people preparing for its jobs", () => {
  it("is an owner, never an admin, an edit or a tool's proposal", async () => {
    const { admin, organizationId, owner, site } = await hiringCompany();

    const input = {
      fixes: [{ changes: [{ id: site.id, model: "BrandSite", set: { paysJobPrep: true } }] }],
      reason: "Pay for job prep",
    };

    await signInAs(admin);

    await expect(runBrandAction({ action: PAY, organizationId })).resolves.toStrictEqual({
      status: "forbidden",
    });

    await signInAs(owner);

    const edits = [
      await publishBrandChanges({ input, organizationId }),
      await proposeBrandChanges({ input, organizationId }),
    ];

    expect(edits.map(({ status }) => status)).toStrictEqual(["invalid", "invalid"]);
    await expect(readPays(organizationId)).resolves.toBe(false);

    await expect(pressAsOwner({ action: PAY, organizationId, owner })).resolves.toMatchObject({
      status: "done",
    });

    await expect(readPays(organizationId)).resolves.toBe(true);
  });

  it("stops at once for an admin, and not for a member or another company's admin", async () => {
    const [{ admin, member, organizationId }, other] = await Promise.all([
      hiringCompany({ pays: true }),
      hiringCompany(),
    ]);

    await signInAs(member);

    await expect(stopPayingForApplicants({ organizationId })).resolves.toMatchObject({
      status: "forbidden",
    });

    await signInAs(other.admin);

    await expect(stopPayingForApplicants({ organizationId })).resolves.toMatchObject({
      status: "notFound",
    });

    await expect(readPays(organizationId)).resolves.toBe(true);

    await signInAs(admin);

    await expect(stopPayingForApplicants({ organizationId })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(readPays(organizationId)).resolves.toBe(false);
  });
});
