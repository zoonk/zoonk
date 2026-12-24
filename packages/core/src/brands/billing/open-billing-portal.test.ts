import { countRows, found, likePattern, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  openBrandAction,
  signBrandAction,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { approveBrandAction } from "../approvals/brand-action-approval";
import { requestBrandAction } from "../approvals/request-brand-action";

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

const action = { input: {}, kind: "openBillingPortal" } as const;

describe("a company's card and invoices", () => {
  beforeEach(() => {
    stripe.createSession.mockReset();
  });

  it("open only with the owner's passkey, and an approval left on screen never opens them again", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;
    const url = `https://billing.stripe.test/${organizationId}`;
    stripe.createSession.mockResolvedValue({ url });

    await found(
      prisma.orm.public.Organization.where({ id: organizationId }).updateAll({
        stripeCustomerId: `cus_${organizationId}`,
      }),
    );

    const key = await signInWithPasskey(owner);
    const requestId = await openBrandAction({ action, organizationId });
    const signed = await signBrandAction({ key, requestId });

    expect(stripe.createSession).not.toHaveBeenCalled();

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({
      returnTo: url,
      status: "done",
    });

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({
      returnTo: `https://${organization.slug}.zoonk.app/dashboard/settings/billing`,
      status: "done",
    });

    expect(stripe.createSession).toHaveBeenCalledOnce();

    await expect(
      countRows(
        prisma.orm.public.Verification.where((row) => row.value.like(likePattern.contains(url))),
      ),
    ).resolves.toBe(0);
  });

  it("have nothing to open before a company ever subscribed", async () => {
    const { organization, owner } = await brandSiteFixture();
    await signInWithPasskey(owner);

    await expect(
      requestBrandAction({ action, organizationId: organization.id }),
    ).resolves.toStrictEqual({ problem: "gone", status: "refused" });
  });
});
