import { countRows, found, likePattern, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pressAsOwner } from "../../_test-utils/brand-member";

const stripe = vi.hoisted(() => ({ createSession: vi.fn() }));

// Stripe is an external service.
vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: {
    billingPortal: {
      configurations: {
        list: async () => ({ data: [{ id: "bpc_company", metadata: { kind: "company" } }] }),
      },
      sessions: { create: stripe.createSession },
    },
  },
}));

vi.mock("./ask-billing", () => import("../../_test-utils/ask-billing-here"));

const action = { input: {}, kind: "openBillingPortal" } as const;

describe("a company's card and invoices", () => {
  beforeEach(() => {
    stripe.createSession.mockReset();
  });

  it("open with one press, and their address is kept nowhere", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;
    const url = `https://billing.stripe.test/${organizationId}`;
    stripe.createSession.mockResolvedValue({ url });

    await found(
      prisma.orm.public.Organization.where({ id: organizationId }).updateAll({
        stripeCustomerId: `cus_${organizationId}`,
      }),
    );

    await expect(pressAsOwner({ action, organizationId, owner })).resolves.toStrictEqual({
      returnTo: url,
      status: "done",
    });

    expect(stripe.createSession).toHaveBeenCalledExactlyOnceWith({
      configuration: "bpc_company",
      customer: `cus_${organizationId}`,
      return_url: `https://${organization.slug}.zoonk.app/dashboard/settings/billing`,
    });

    await expect(
      countRows(
        prisma.orm.public.Verification.where((row) => row.value.like(likePattern.contains(url))),
      ),
    ).resolves.toBe(0);
  });

  it("have nothing to open before a company ever subscribed", async () => {
    const { organization, owner } = await brandSiteFixture();

    await expect(
      pressAsOwner({ action, organizationId: organization.id, owner }),
    ).resolves.toStrictEqual({ problem: "gone", status: "refused" });
  });
});
