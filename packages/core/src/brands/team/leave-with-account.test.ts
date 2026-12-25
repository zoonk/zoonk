import { deleteUserDependenciesBeforeAuthDelete } from "@zoonk/auth/account-deletion";
import { type User, db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture } from "../../_test-utils/brand-member";
import { setAiPrice } from "../../_test-utils/company-learner";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { registerServerSinks } from "../../server-sinks";
import {
  handleCompanyEvent,
  listBilledCompanies,
  reconcileCompanyBill,
} from "../billing/handle-company-event";
import { findBrandSubscription } from "../sites/subscription";
import { keepPagesOwned } from "./keep-owned";
import { claimNewOwnerMail } from "./new-owner-mail";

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

function cleanUpBeforeDeleting(user: User) {
  const flush = runDeferredWork();
  return deleteUserDependenciesBeforeAuthDelete(user).then(() => flush);
}

/** As Better Auth does it: our cleanup, the account, then what waited for the response. */
async function deleteAccount(user: User) {
  const flush = await cleanUpBeforeDeleting(user);
  await db.delete(tables.users).where(eq(tables.users.id, user.id));
  await flush();
}

function findOwners(organizationId: string) {
  return db.query.members
    .findMany({ columns: { userId: true }, where: { organizationId, role: "owner" } })
    .then((owners) => owners.map(({ userId }) => userId));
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
    const banned = await brandMemberFixture({ organizationId, role: "owner" });
    await brandMemberFixture({ organizationId, role: "member" });
    await db.update(tables.users).set({ banned: true }).where(eq(tables.users.id, banned.user.id));

    const { update } = fake.client.subscriptions;

    fake.client.subscriptions.update = async () => {
      throw new Error("socket hang up");
    };

    await deleteAccount(owner);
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

  it("gives the page to one admin and tells them once, when both owners leave at the same time", async () => {
    const { organizationId, owner, planId } = await paidCompany();
    const second = await brandMemberFixture({ organizationId, role: "owner" });
    const admin = await brandMemberFixture({ organizationId, role: "admin" });
    await brandMemberFixture({ organizationId, role: "admin" });

    await db
      .update(tables.subscriptions)
      .set({ status: "unpaid" })
      .where(eq(tables.subscriptions.stripeSubscriptionId, planId));

    await Promise.all([deleteAccount(owner), deleteAccount(second.user)]);

    await expect(findOwners(organizationId)).resolves.toStrictEqual([admin.user.id]);

    await expect(fake.client.subscriptions.retrieve(planId)).resolves.toMatchObject({
      cancel_at_period_end: false,
    });

    const mails = [...(await claimNewOwnerMail()), ...(await claimNewOwnerMail())];

    expect(mails.filter(({ email }) => email === admin.user.email)).toMatchObject([
      { hasPlan: true, url: expect.stringContaining("/dashboard/settings/billing") },
    ]);
  });

  it("keeps the page and its plan theirs when the deletion fails", async () => {
    const { organizationId, owner, planId } = await paidCompany();
    await brandMemberFixture({ organizationId, role: "admin" });

    const flush = await cleanUpBeforeDeleting(owner);
    await flush();
    await reconcileCompanyBill(organizationId);

    await expect(findOwners(organizationId)).resolves.toStrictEqual([owner.id]);

    await expect(fake.client.subscriptions.retrieve(planId)).resolves.toMatchObject({
      cancel_at_period_end: false,
    });
  });

  it("gives a page without a plan to an admin on the hourly run, when the deletion couldn't", async () => {
    const { organization, owner } = await brandSiteFixture();
    const admin = await brandMemberFixture({ organizationId: organization.id, role: "admin" });

    await db.delete(tables.users).where(eq(tables.users.id, owner.id));
    await keepPagesOwned();

    await expect(findOwners(organization.id)).resolves.toStrictEqual([admin.user.id]);
  });
});
