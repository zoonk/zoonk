import { deleteUserDependenciesBeforeAuthDelete } from "@zoonk/auth/account-deletion";
import { registerCompanyLeaver } from "@zoonk/auth/company-leaver";
import { type User, db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture } from "../../_test-utils/brand-member";
import { setAiPrice } from "../../_test-utils/company-learner";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { listFollowUps } from "../../follow-ups/follow-up-rows";
import { registerServerSinks } from "../../server-sinks";
import {
  handleCompanyEvent,
  listBilledCompanies,
  reconcileCompanyBill,
} from "../billing/handle-company-event";
import { findBrandSubscription } from "../sites/subscription";
import { findNewOwnerNews } from "./new-owner-news";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

// Stripe and the file store are external services; the ledger they're checked against is real.
vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("@vercel/blob", () => ({
  del: vi.fn(),
  list: vi.fn(async () => ({ blobs: [], hasMore: false })),
}));

vi.mock("../billing/ask-billing", () => import("../../_test-utils/ask-billing-here"));

let fake: ReturnType<typeof createFakeStripe>;

async function paidCompany() {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const customer = `cus_${organizationId}`;

  await db
    .update(tables.organizations)
    .set({ stripeCustomerId: customer })
    .where(eq(tables.organizations.id, organizationId));

  const plan = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
  await handleCompanyEvent(companyEvent("checkout.session", plan.id));

  return { organizationId, owner, planId: plan.id };
}

/** As Better Auth does it: our cleanup first, then the account and all that goes with it. */
async function deleteAccount(user: User) {
  const flush = runDeferredWork();
  await deleteUserDependenciesBeforeAuthDelete(user);
  await db.delete(tables.users).where(eq(tables.users.id, user.id));
  await flush();
}

describe("an owner who deletes their account", () => {
  beforeEach(() => {
    setAiPrice();
    registerServerSinks();
    fake = createFakeStripe();
    stripe.client = fake.client;
  });

  it("ends the plan with its paid month when nobody else can run the page, once Stripe answers", async () => {
    const { organizationId, owner, planId } = await paidCompany();
    await brandMemberFixture({ organizationId, role: "member" });

    const { update } = fake.client.subscriptions;

    fake.client.subscriptions.update = async () => {
      throw new Error("socket hang up");
    };

    await deleteAccount(owner);

    await expect(db.query.users.findFirst({ where: { id: owner.id } })).resolves.toBeUndefined();

    fake.client.subscriptions.update = update;

    await expect(listBilledCompanies()).resolves.toContain(organizationId);

    await reconcileCompanyBill(organizationId);

    await expect(fake.client.subscriptions.retrieve(planId)).resolves.toMatchObject({
      cancel_at_period_end: true,
      status: "active",
    });

    await expect(findBrandSubscription({ organizationId })).resolves.toMatchObject({
      cancelAtPeriodEnd: true,
    });
  });

  it("gives the page to an admin on the hourly run when the deletion couldn't", async () => {
    const { organizationId, owner, planId } = await paidCompany();
    const { member } = await brandMemberFixture({ organizationId, role: "admin" });

    registerCompanyLeaver(async () => {
      throw new Error("The page couldn't be passed on");
    });

    await deleteAccount(owner);
    await reconcileCompanyBill(organizationId);

    await expect(db.query.members.findFirst({ where: { id: member.id } })).resolves.toMatchObject({
      role: "owner",
    });

    await expect(fake.client.subscriptions.retrieve(planId)).resolves.toMatchObject({
      cancel_at_period_end: false,
    });
  });

  it("gives the page to an admin and tells them, even when both owners leave at once", async () => {
    const { organizationId, owner, planId } = await paidCompany();
    const second = await brandMemberFixture({ organizationId, role: "owner" });
    const banned = await brandMemberFixture({ organizationId, role: "admin" });
    const admin = await brandMemberFixture({ organizationId, role: "admin" });
    await brandMemberFixture({ organizationId, role: "admin" });

    await db.update(tables.users).set({ banned: true }).where(eq(tables.users.id, banned.user.id));
    await Promise.all([deleteAccount(owner), deleteAccount(second.user)]);

    await expect(
      db.query.members.findMany({
        columns: { userId: true },
        where: { organizationId, role: "owner" },
      }),
    ).resolves.toStrictEqual([{ userId: admin.user.id }]);

    await reconcileCompanyBill(organizationId);

    await expect(fake.client.subscriptions.retrieve(planId)).resolves.toMatchObject({
      cancel_at_period_end: false,
      status: "active",
    });

    await expect(listFollowUps(admin.user.id)).resolves.toMatchObject([
      { input: { organizationId }, kind: "tellNewOwner" },
    ]);

    await expect(
      findNewOwnerNews({ organizationId, userId: admin.user.id }),
    ).resolves.toMatchObject({
      email: admin.user.email,
      hasPlan: true,
      url: expect.stringContaining("/dashboard/settings/billing"),
    });
  });
});
