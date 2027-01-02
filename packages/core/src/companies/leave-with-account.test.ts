import { deleteUserDependenciesBeforeAuthDelete } from "@zoonk/auth/account-deletion";
import { type User, db, eq, foundRow, tables } from "@zoonk/db";
import { beforeNextStatement } from "@zoonk/testing/before-next-statement";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture } from "../_test-utils/brand-member";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { createFakeStripe } from "../_test-utils/fake-stripe";
import { nameCustomer } from "../_test-utils/name-customer";
import {
  reconcileCompanyBill,
  syncCompanySubscription,
} from "../brands/billing/handle-company-event";
import { listBilledCompanies } from "../brands/billing/list-billed-companies";
import { keepPagesOwned } from "../brands/team/keep-owned";
import { claimNewOwnerMail } from "../brands/team/new-owner-mail";
import { registerServerSinks } from "../server-sinks";
import { anEmail } from "../teams/_test-utils/an-email";
import { payByCard } from "../teams/_test-utils/pay-by-card";
import { makeCompany } from "../teams/_test-utils/teams-world";
import { everyCompanyDb } from "../teams/access/system-db";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("@vercel/blob", () => ({
  del: vi.fn(),
  list: vi.fn(async () => ({ blobs: [], hasMore: false })),
}));

vi.mock("../brands/billing/ask-billing", () => import("../_test-utils/ask-billing-here"));

let fake: ReturnType<typeof createFakeStripe>;

async function makePage({ hasAdmin }: { hasAdmin: boolean }) {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const admin = hasAdmin ? await brandMemberFixture({ organizationId, role: "admin" }) : null;
  const customer = await nameCustomer(organizationId);
  const { id: card } = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
  await syncCompanySubscription(card);
  return { admin: admin?.user ?? null, card, organizationId, owner };
}

async function companyOf(owner: User, { hasNext }: { hasNext: boolean }) {
  const { db: client, organizationId } = await makeCompany();
  const next = hasNext ? await userFixture() : null;

  const people = [
    { name: "Owner", role: "owns" as const, userId: owner.id },
    ...(next ? [{ name: "Next", role: "runs" as const, userId: next.id }] : []),
  ];

  for (const person of people) {
    const { id: personId } = foundRow(
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as they came.
      await client
        .insert(tables.teamsPeople)
        .values({ ...person, approvedAt: new Date(), email: anEmail() })
        .returning(),
    );

    // oxlint-disable-next-line no-await-in-loop -- The same.
    await client.insert(tables.teamsStays).values({ fromDay: new Date("2026-01-01"), personId });
  }

  const card = await payByCard(fake, { organizationId });
  await syncCompanySubscription(card);
  return { card, next, organizationId };
}

async function makeOwner({ hasOthers }: { hasOthers: boolean }) {
  const { owner, ...page } = await makePage({ hasAdmin: hasOthers });
  return { company: await companyOf(owner, { hasNext: hasOthers }), owner, page };
}

/** As Better Auth does it: our cleanup, the account, then what waited for the response. */
async function deleteAccount(user: User) {
  const flush = runDeferredWork();
  await deleteUserDependenciesBeforeAuthDelete(user);
  await db.delete(tables.users).where(eq(tables.users.id, user.id));
  await flush();
}

/** Our hourly job, over these. */
async function passHour(...organizationIds: string[]) {
  await keepPagesOwned();

  for (const organizationId of organizationIds) {
    // oxlint-disable-next-line no-await-in-loop -- The order is the job's own.
    await reconcileCompanyBill(organizationId);
  }
}

const readCard = (id: string) => fake.client.subscriptions.retrieve(id);

const pageOwners = (organizationId: string) =>
  db.query.members
    .findMany({ columns: { userId: true }, where: { organizationId, role: "owner" } })
    .then((owners) => owners.map(({ userId }) => userId));

const readCompany = async (organizationId: string) => {
  const [company, owners, handOvers] = await Promise.all([
    everyCompanyDb(db).query.teamsCompanies.findFirst({ where: { organizationId } }).then(foundRow),
    everyCompanyDb(db).query.teamsPeople.findMany({ where: { organizationId, role: "owns" } }),
    everyCompanyDb(db).query.teamsHistories.findMany({ where: { organizationId } }),
  ]);

  return {
    isClosed: company.closedAt !== null,
    owners: owners.map(({ userId }) => userId),
    said: handOvers.map(({ what }) => what),
  };
};

type Owned = Awaited<ReturnType<typeof makeOwner>>;

const readBoth = async ({ company, page }: Owned) => ({
  company: await readCompany(company.organizationId),
  pageOwners: await pageOwners(page.organizationId),
});

const handedOver = ({ company, page }: Owned) => ({
  company: { isClosed: false, owners: [company.next?.id], said: ["handOver"] },
  pageOwners: [page.admin?.id],
});

describe("somebody who owns a page of Brands and a company of Teams, and deletes their account", () => {
  beforeEach(() => {
    registerServerSinks();
    fake = createFakeStripe();
    stripe.client = fake.client;
  });

  it("hands each over once, by its own rule, and both cards go on", async () => {
    const owned = await makeOwner({ hasOthers: true });
    const { company, owner, page } = owned;

    await deleteAccount(owner);
    await passHour(page.organizationId, company.organizationId);

    await expect(readBoth(owned)).resolves.toStrictEqual(handedOver(owned));

    await expect(readCard(page.card)).resolves.toMatchObject({
      cancel_at_period_end: false,
      status: "active",
    });

    await expect(readCard(company.card)).resolves.toMatchObject({
      cancel_at_period_end: false,
      status: "active",
    });

    const mails = [...(await claimNewOwnerMail()), ...(await claimNewOwnerMail())];

    expect(mails.filter(({ email }) => email === page.admin?.email)).toHaveLength(1);
  });

  it("ends each once with nobody else: a page's card with its month, a company's at once", async () => {
    const { company, owner, page } = await makeOwner({ hasOthers: false });
    const cancel = vi.spyOn(fake.client.subscriptions, "cancel");
    const update = vi.spyOn(fake.client.subscriptions, "update");

    await deleteAccount(owner);
    await passHour(page.organizationId, company.organizationId);
    await passHour(page.organizationId, company.organizationId);

    await expect(readCard(page.card)).resolves.toMatchObject({
      cancel_at_period_end: true,
      status: "active",
    });

    await expect(readCard(company.card)).resolves.toMatchObject({ status: "canceled" });

    await expect(readCompany(company.organizationId)).resolves.toMatchObject({
      isClosed: true,
      said: ["accountGone", "closeOwnerless"],
    });

    expect(update.mock.calls.filter(([id]) => id === page.card)).toHaveLength(1);
    expect(cancel.mock.calls.map(([id]) => id)).toStrictEqual([company.card]);
  });

  it.each([
    { read: 'from "members"', stays: "page" },
    { read: 'from "teams_people"', stays: "company" },
  ])(
    "settles the other when the $stays can't be read, and our hourly job does that one",
    async ({ read, stays }) => {
      const owned = await makeOwner({ hasOthers: true });
      const { company, owner, page } = owned;

      beforeNextStatement(read, async () => {
        throw new Error("canceling statement due to statement timeout");
      });

      await deleteAccount(owner);

      const now = await readBoth(owned);
      const { company: nextCompany, pageOwners: nextOwners } = handedOver(owned);

      expect(now).toStrictEqual({
        company:
          stays === "company" ? { isClosed: false, owners: [owner.id], said: [] } : nextCompany,
        pageOwners: stays === "page" ? [] : nextOwners,
      });

      await expect(listBilledCompanies()).resolves.toContain(company.organizationId);

      await passHour(page.organizationId, company.organizationId);

      await expect(readBoth(owned)).resolves.toStrictEqual(handedOver(owned));
    },
  );
});
