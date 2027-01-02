import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { taskResult } from "@zoonk/testing/task-result";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { actorOf, getBillPeriod } from "../../_test-utils/company-learner";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { companyEvent, createFakeStripe, paidNow } from "../../_test-utils/fake-stripe";
import { waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { nameCustomer } from "../../_test-utils/name-customer";
import { logAiCall } from "../../ai-calls/ai-call-log";
import { getMemberSession } from "../../users/get-session";
import { removeBrandPage } from "../pages/manage";
import { findBrandSubscription } from "../sites/subscription";
import { listHeld } from "./_utils/held";
import { listPeriodsToBill } from "./_utils/periods-to-bill";
import { askBilling, pressBilling } from "./ask-billing";
import { claimBillNotices } from "./bill-notices";
import { cancelCompanyPlan, subscribeCompany } from "./billing-actions";
import { chargeHold } from "./charges";
import { confirmCheckout, isCheckoutUnsaved } from "./confirm-checkout";
import { handleCompanyEvent, reconcileCompanyBill } from "./handle-company-event";
import { holdCompanyWork } from "./hold-company-work";
import { placeHolds } from "./holds";
import { listBilledCompanies } from "./list-billed-companies";
import { saveCompanySubscription } from "./save-company-subscription";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

// Stripe is an external service; the ledger it's checked against is real.
vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("./ask-billing", () => import("../../_test-utils/ask-billing-here"));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready" })),
}));

const LIVE_DAYS = 29;
const DAYS_IN_MONTH = 30;

let fake: ReturnType<typeof createFakeStripe>;

async function subscribedCompany(days = LIVE_DAYS) {
  const { organization, owner } = await brandSiteFixture();
  const customer = `cus_${organization.id}`;
  const organizationId = organization.id;

  await db
    .update(tables.organizations)
    .set({ stripeCustomerId: customer })
    .where(eq(tables.organizations.id, organizationId));

  const subscription = fake.addSubscription({
    customer,
    organizationId,
    startsAt: new Date(Date.now() - days * MS_PER_DAY),
  });

  await handleCompanyEvent(companyEvent("checkout.session", subscription.id));

  const actor = actorOf(organization, owner);

  return { actor, customer, organizationId, subscriptionId: subscription.id };
}

/** Until someone waits for the plan that another transaction has locked. */
async function waitForPlanLock(subscriptionId: string) {
  const { rows } = await db.execute<{ pid: number }>(sql`
    SELECT pid FROM pg_locks
    WHERE locktype = 'advisory' AND granted
      AND objid::bigint = hashtext(${subscriptionId})::bigint & 4294967295
  `);

  await waitForBlockedStatement(foundRow(rows[0]).pid, /pg_advisory_xact_lock/u);
}

/** An owner who presses Billing's buttons, and whose company has no plan yet. */
async function ownerPress() {
  const { organization, owner } = await brandSiteFixture();
  return { organizationId: organization.id, slug: organization.slug, userId: owner.id };
}

/** In the dashboard, on the company's own address. */
async function signInOnSite({
  organizationId,
  role,
  user,
}: {
  organizationId: string;
  role: string;
  user: { email: string; id: string; name: string };
}) {
  const session = foundRow(
    await db
      .insert(tables.sessions)
      .values({
        expiresAt: new Date(Date.now() + MS_PER_DAY),
        token: crypto.randomUUID(),
        userId: user.id,
      })
      .returning(),
  );

  vi.mocked(getMemberSession).mockResolvedValue({
    role,
    session,
    site: { custom: false, hostname: "acme.zoonk.app", organizationId },
    user: { ...user, isAnonymous: false },
  });
}

async function use({
  key,
  micros,
  organizationId,
}: {
  key: string;
  micros: number;
  organizationId: string;
}) {
  await db.transaction(async (tx) => {
    const held = await placeHolds(tx, {
      asks: [
        { id: `${organizationId}:${key}`, micros: 500_000, work: "lesson" },
        { id: `${organizationId}:${key}`, micros: 100_000, work: "finish" },
      ],
      now: new Date(),
      organizationId,
    });

    const [writing = "", finish = ""] = held.status === "held" ? held.ids : [];

    await chargeHold(tx, {
      holdId: writing,
      kind: "ai",
      micros,
      occurredAt: new Date(),
      sourceKey: key,
    });

    await chargeHold(tx, {
      holdId: finish,
      kind: "lesson",
      micros: 100_000,
      occurredAt: new Date(),
      sourceKey: `${key}:lesson`,
    });
  });
}

function linesOf(invoiceId: string) {
  return fake.rows.items
    .filter((item) => item.invoice === invoiceId)
    .map(({ amount, description }) => [description, amount])
    .toSorted((a, b) => String(a[0]).localeCompare(String(b[0])));
}

const BOTH_LINES = [
  ["AI usage", 38],
  ["Completed lessons (1)", 10],
];

function findPlan(stripeSubscriptionId: string) {
  return db.query.subscriptions.findFirst({ where: { stripeSubscriptionId } }).then(foundRow);
}

/** What Stripe has once a plan nobody should have paid for is taken back. */
const GIVEN_BACK = { refunds: [{ amount: 4900 }], subscriptions: [{ status: "canceled" }] };

/** One with a plan our team agreed on, which ended this many days from now when it says so. */
async function contractedBrand(endsIn?: number) {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const customer = await nameCustomer(organizationId);

  await contractFixture({
    endedOn: endsIn === undefined ? null : new Date(Date.now() + endsIn * MS_PER_DAY),
    organizationId,
    product: "brands",
  });

  return { customer, organization, organizationId, owner };
}

describe("a company's invoices", () => {
  beforeEach(() => {
    fake = createFakeStripe();
    stripe.client = fake.client;
  });

  it("adds a month's usage to the renewal once, however often and in whatever order we hear", async () => {
    const { organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "first", micros: 389_999, organizationId });

    const renewal = fake.renew(subscriptionId);
    const created = companyEvent("invoice", subscriptionId);
    const updated = companyEvent("subscription", subscriptionId);

    await Promise.all([handleCompanyEvent(created), handleCompanyEvent(updated)]);
    fake.forgetKeys();
    await handleCompanyEvent(updated);
    await handleCompanyEvent(created);

    expect(linesOf(renewal.id)).toStrictEqual(BOTH_LINES);
    expect(fake.rows.items).toHaveLength(2);
  });

  it("puts running work on the next month, and never bills the closed one again", async () => {
    const { organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "running", micros: 389_999, organizationId });
    fake.renew(subscriptionId);
    await handleCompanyEvent(companyEvent("invoice", subscriptionId));

    const hold = foundRow(
      await db.query.brandHolds.findFirst({
        where: { organizationId, settledAt: { isNull: true } },
      }),
    );

    await db.transaction((tx) =>
      chargeHold(tx, {
        holdId: hold.id,
        kind: "ai",
        micros: 10_000,
        occurredAt: new Date(),
        sourceKey: "late",
      }),
    );

    const next = await getBillPeriod(organizationId);

    expect(next.id).not.toBe(hold.periodId);
    expect(next).toMatchObject({ closedAt: null, settledMicros: 10_000n });
    await expect(listPeriodsToBill(organizationId)).resolves.toStrictEqual([]);
  });

  it("finishes a renewal that stopped after Stripe took one line", async () => {
    const { organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "first", micros: 389_999, organizationId });
    const renewal = fake.renew(subscriptionId);

    const { create } = fake.client.invoiceItems;

    // The AI line is accepted and its answer lost; the other never arrives.
    fake.client.invoiceItems.create = async (input, options) => {
      if ((input.metadata as Record<string, string>).charge === "ai") {
        await create(input, options);
      }

      throw new Error("socket hang up");
    };

    await expect(handleCompanyEvent(companyEvent("invoice", subscriptionId))).rejects.toThrow(
      "socket hang up",
    );

    fake.client.invoiceItems.create = create;
    fake.forgetKeys();
    fake.set("invoices", renewal.id, { status: "open" });
    await reconcileCompanyBill(organizationId);
    await reconcileCompanyBill(organizationId);

    const own = fake.rows.invoices.filter((invoice) => invoice.metadata.periodId);

    expect(linesOf(renewal.id)).toStrictEqual([BOTH_LINES[0]]);
    expect(own).toMatchObject([{ status: "open" }]);
    expect(linesOf(own[0]!.id)).toStrictEqual([BOTH_LINES[1]]);
  });

  it("never puts what a plan that ended left running on the company's next plan", async () => {
    const { customer, organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "first", micros: 389_999, organizationId });

    const late = foundRow(
      await db.query.brandHolds.findFirst({
        where: { organizationId, settledAt: { isNull: true } },
      }),
    );

    await fake.client.subscriptions.cancel(subscriptionId);
    await reconcileCompanyBill(organizationId);

    vi.useFakeTimers({ now: Date.now() + MS_PER_HOUR, toFake: ["Date"] });
    const next = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    await handleCompanyEvent(companyEvent("checkout.session", next.id));

    await db.transaction((tx) =>
      chargeHold(tx, {
        holdId: late.id,
        kind: "ai",
        micros: 30_000,
        occurredAt: new Date(),
        sourceKey: "late",
      }),
    );

    const period = await getBillPeriod(organizationId);
    const held = await listHeld(db, [organizationId]);

    expect(period).toMatchObject({ closedAt: null, settledMicros: 0n });
    expect(held.map(({ subscriptionId: planId }) => planId)).not.toContain(period.subscriptionId);
  });

  it("finishes the last invoice after Stripe took it and its answer got lost", async () => {
    const { organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "first", micros: 389_999, organizationId });
    await fake.client.subscriptions.cancel(subscriptionId);

    const { create } = fake.client.invoices;

    fake.client.invoices.create = async (input, options) => {
      await create(input, options);
      throw new Error("socket hang up");
    };

    await expect(reconcileCompanyBill(organizationId)).rejects.toThrow("socket hang up");

    fake.client.invoices.create = create;
    const own = () => fake.rows.invoices.filter((invoice) => invoice.metadata.periodId);

    // Until its lines are there, Stripe can't collect it.
    expect(own()).toMatchObject([{ auto_advance: false, status: "draft" }]);

    // Someone closes it by hand meanwhile.
    fake.set("invoices", own()[0]!.id, { status: "void" });
    await reconcileCompanyBill(organizationId);
    fake.forgetKeys();
    await reconcileCompanyBill(organizationId);

    expect(own()).toMatchObject([{ status: "void" }, { auto_advance: true, status: "open" }]);
    expect(linesOf(own()[1]!.id)).toStrictEqual(BOTH_LINES);
    expect(fake.rows.items).toHaveLength(2);
  });

  it("sends one last invoice when the plan ends", async () => {
    const { actor, organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "first", micros: 389_999, organizationId });

    const bound = cancelCompanyPlan.bind({});

    await expect(bound?.run(actor)).resolves.toStrictEqual({ status: "done" });
    expect(fake.rows.items).toHaveLength(0);

    // A checkout leaves the card on the plan alone, so Stripe charges no other invoice without it.
    fake.set("subscriptions", subscriptionId, { default_payment_method: "pm_checkout" });
    await fake.client.subscriptions.cancel(subscriptionId);
    const ended = companyEvent("subscription", subscriptionId);
    await Promise.all([handleCompanyEvent(ended), handleCompanyEvent(ended)]);
    fake.forgetKeys();
    await handleCompanyEvent(ended);

    const own = fake.rows.invoices.filter((invoice) => invoice.metadata.periodId);

    expect(own).toMatchObject([{ default_payment_method: "pm_checkout", status: "open" }]);
    expect(linesOf(own[0]!.id)).toStrictEqual(BOTH_LINES);
  });

  it("cancels the card that stays when two were paid at once, and not the one we stop", async () => {
    const { actor, customer, organizationId, subscriptionId } = await subscribedCompany();
    const second = fake.addSubscription({ customer, organizationId, startsAt: new Date() });

    // Saved, and not canceled in Stripe yet.
    await saveCompanySubscription(second.id);
    await cancelCompanyPlan.bind({})?.run(actor);

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ cancelAtPeriodEnd: true });
    await expect(findPlan(second.id)).resolves.toMatchObject({ cancelAtPeriodEnd: false });
  });

  it("ends the plan at once when the page is taken down, for good, with one last invoice", async () => {
    const { organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "first", micros: 389_999, organizationId });

    await expect(removeBrandPage({ organizationId })).resolves.toStrictEqual({ status: "removed" });

    const own = fake.rows.invoices.filter((invoice) => invoice.metadata.periodId);

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ status: "canceled" });
    expect(own).toMatchObject([{ status: "open" }]);
    expect(linesOf(own[0]!.id)).toStrictEqual(BOTH_LINES);
    expect(fake.rows.refunds).toHaveLength(0);

    // Someone puts the page back, and Stripe repeats itself.
    await db
      .update(tables.brandSites)
      .set({ removedAt: null })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await handleCompanyEvent(companyEvent("subscription", subscriptionId));
    fake.forgetKeys();
    await reconcileCompanyBill(organizationId);

    await expect(findBrandSubscription({ organizationId })).resolves.toBeNull();
    expect(fake.rows.invoices.filter((invoice) => invoice.metadata.periodId)).toHaveLength(1);
  });

  it("takes the page down when Stripe doesn't answer, and ends the plan on the next hourly run", async () => {
    const { organizationId, subscriptionId } = await subscribedCompany();
    await use({ key: "first", micros: 389_999, organizationId });

    const { cancel } = fake.client.subscriptions;

    fake.client.subscriptions.cancel = async () => {
      throw new Error("socket hang up");
    };

    await expect(removeBrandPage({ organizationId })).resolves.toStrictEqual({ status: "removed" });
    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ status: "active" });

    fake.client.subscriptions.cancel = cancel;

    await expect(listBilledCompanies()).resolves.toContain(organizationId);

    await Promise.all([reconcileCompanyBill(organizationId), reconcileCompanyBill(organizationId)]);

    const own = fake.rows.invoices.filter((invoice) => invoice.metadata.periodId);

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ status: "canceled" });
    expect(own).toHaveLength(1);
    expect(linesOf(own[0]!.id)).toStrictEqual(BOTH_LINES);
  });

  it("ends a checkout paid after the page was taken down, and gives its money back", async () => {
    const { customer, organizationId, subscriptionId } = await subscribedCompany();
    await fake.client.subscriptions.cancel(subscriptionId);
    await handleCompanyEvent(companyEvent("subscription", subscriptionId));

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date(Date.now() - MS_PER_MINUTE) })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const late = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    const completed = companyEvent("checkout.session", late.id);
    await handleCompanyEvent(completed);
    await handleCompanyEvent(completed);

    await expect(findPlan(late.id)).resolves.toMatchObject({ status: "canceled" });
    expect(fake.rows.refunds).toHaveLength(1);
  });

  it("gives back a renewal paid after the page was taken down, and keeps what was used", async () => {
    const { organizationId, subscriptionId } = await subscribedCompany(DAYS_IN_MONTH);
    await use({ key: "first", micros: 389_999, organizationId });

    const renewal = fake.renew(subscriptionId);
    fake.set("invoices", renewal.id, { payments: { data: [] } });
    const event = companyEvent("invoice", subscriptionId);
    await handleCompanyEvent(event);

    expect(linesOf(renewal.id)).toStrictEqual(BOTH_LINES);

    fake.set("invoices", renewal.id, { status: "open" });
    await removeBrandPage({ organizationId });

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ status: "canceled" });
    expect(fake.rows.refunds).toHaveLength(0);

    // The bank says yes only now: a month at $49, with 48 cents used before.
    fake.set("invoices", renewal.id, { payments: { data: [paidNow(4948)] }, status: "paid" });
    await handleCompanyEvent(event);
    fake.forgetKeys();
    await handleCompanyEvent(event);
    await reconcileCompanyBill(organizationId);

    expect(fake.rows.refunds).toMatchObject([{ amount: 4900 }]);
  });

  it("gives back a plan paid by card beside a contract, and opens no checkout for one", async () => {
    const { customer, organization, organizationId, owner } = await contractedBrand();
    const { id } = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    const event = companyEvent("subscription", id);
    await handleCompanyEvent(event);
    await handleCompanyEvent(event);

    expect(fake.rows).toMatchObject(GIVEN_BACK);

    const actor = {
      clientId: "dashboard",
      organizationId,
      role: "owner",
      seesTeam: true,
      slug: organization.slug,
      userId: owner.id,
    } as const;

    await expect(subscribeCompany.bind({})?.run(actor)).resolves.toMatchObject({
      problem: "alreadySubscribed",
    });
  });

  it.each([
    ["runs still", false],
    ["ended already", true],
  ])(
    "gives back a plan paid during a contract that ended since, when it %s",
    async (_, hasEnded) => {
      const { customer, organizationId } = await contractedBrand(-1);

      const { id } = fake.addSubscription({
        customer,
        organizationId,
        startsAt: new Date(Date.now() - 3 * MS_PER_DAY),
      });

      if (hasEnded) {
        await fake.client.subscriptions.cancel(id);
      }

      await handleCompanyEvent(companyEvent("subscription", id));
      await handleCompanyEvent(companyEvent("subscription", id));
      await reconcileCompanyBill(organizationId);

      expect(fake.rows.refunds).toMatchObject([{ amount: 4900 }]);
      expect(fake.rows.subscriptions).toMatchObject([{ status: "canceled" }]);
    },
  );

  it("gives back a plan paid beside a contract after the page was taken down", async () => {
    const { customer, organizationId } = await contractedBrand();

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date(Date.now() - MS_PER_MINUTE) })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const { id } = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    await handleCompanyEvent(companyEvent("checkout.session", id));
    await handleCompanyEvent(companyEvent("checkout.session", id));

    expect(fake.rows).toMatchObject(GIVEN_BACK);
  });

  it("starts a plan once the bank confirms its first payment, and asks nothing before", async () => {
    const { organization } = await brandSiteFixture();
    const customer = `cus_${organization.id}`;

    await db
      .update(tables.organizations)
      .set({ stripeCustomerId: customer })
      .where(eq(tables.organizations.id, organization.id));

    const { id } = fake.addSubscription({
      customer,
      organizationId: organization.id,
      startsAt: new Date(),
    });

    fake.set("subscriptions", id, { status: "incomplete" });
    await handleCompanyEvent(companyEvent("subscription", id));
    await reconcileCompanyBill(organization.id);

    await expect(findPlan(id)).resolves.toMatchObject({ status: "incomplete" });

    await expect(
      db.$count(tables.brandPeriods, eq(tables.brandPeriods.organizationId, organization.id)),
    ).resolves.toBe(0);

    fake.set("subscriptions", id, { status: "active" });
    await handleCompanyEvent(companyEvent("subscription", id));

    await expect(getBillPeriod(organization.id)).resolves.toMatchObject({ closedAt: null });
  });

  it("cancels and gives back a plan beside a contract once the bank confirms its payment", async () => {
    const { customer, organizationId } = await contractedBrand();

    const { id, latest_invoice: invoice } = fake.addSubscription({
      customer,
      organizationId,
      startsAt: new Date(),
    });

    fake.set("subscriptions", id, { status: "incomplete" });
    fake.set("invoices", String(invoice), { payments: { data: [] }, status: "open" });
    await handleCompanyEvent(companyEvent("invoice", id));

    expect(fake.rows.subscriptions).toMatchObject([{ status: "incomplete" }]);
    expect(fake.rows.refunds).toStrictEqual([]);

    fake.set("invoices", String(invoice), { payments: { data: [paidNow()] }, status: "paid" });
    fake.set("subscriptions", id, { status: "active" });
    await handleCompanyEvent(companyEvent("invoice", id));
    fake.forgetKeys();
    await handleCompanyEvent(companyEvent("invoice", id));

    expect(fake.rows).toMatchObject(GIVEN_BACK);
  });

  it("keeps a cancellation when an older look at Stripe is saved after it", async () => {
    const { subscriptionId } = await subscribedCompany();
    const { retrieve } = fake.client.subscriptions;
    const newer: Promise<unknown>[] = [];

    fake.client.subscriptions.retrieve = async (id) => {
      const older = await retrieve(id);
      fake.client.subscriptions.retrieve = retrieve;
      fake.set("subscriptions", id, { cancel_at_period_end: true });
      newer.push(asAnotherRequest(() => saveCompanySubscription(id)));
      await asAnotherRequest(() => waitForPlanLock(id));
      return older;
    };

    await saveCompanySubscription(subscriptionId);
    await Promise.all(newer);

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ cancelAtPeriodEnd: true });
  });

  it("keeps paying for a week after a failed renewal, and tells the owners once", async () => {
    // The failed renewal began a period six days ago.
    const { organizationId, subscriptionId } = await subscribedCompany(DAYS_IN_MONTH + 6);
    fake.renew(subscriptionId);
    fake.set("subscriptions", subscriptionId, { status: "past_due" });

    await handleCompanyEvent(companyEvent("invoice", subscriptionId));
    await handleCompanyEvent(companyEvent("subscription", subscriptionId));

    const work = { costMicros: 1000, organizationId };

    await expect(holdCompanyWork({ ...work, id: `${organizationId}:1` })).resolves.toMatchObject({
      status: "held",
    });

    const notices = await Promise.all([
      claimBillNotices(organizationId),
      claimBillNotices(organizationId),
    ]);

    expect(notices.flat()).toMatchObject([{ kind: "paymentFailed" }]);

    // Only a company that trains its people has days to leave out: a page's month was paid at once.
    await expect(
      db.$count(
        tables.brandPeriods,
        matching.brandPeriods({ NOT: { pauses: { eq: [] } }, organizationId }),
      ),
    ).resolves.toBe(0);

    await db
      .update(tables.subscriptions)
      .set({ periodStart: new Date(Date.now() - 8 * MS_PER_DAY) })
      .where(eq(tables.subscriptions.referenceId, organizationId));

    await expect(holdCompanyWork({ ...work, id: `${organizationId}:2` })).resolves.toStrictEqual({
      status: "unpaid",
    });
  });

  it("finds a subscription whose events never came", async () => {
    const { organization } = await brandSiteFixture();
    const organizationId = organization.id;
    const customer = await nameCustomer(organizationId);
    fake.addSubscription({ customer, organizationId, startsAt: new Date() });

    await expect(listBilledCompanies()).resolves.toContain(organizationId);

    await reconcileCompanyBill(organizationId);

    await expect(
      db.query.subscriptions.findFirst({ where: { referenceId: organizationId } }),
    ).resolves.toMatchObject({ plan: "company", status: "active" });
  });

  it("ignores a learner's subscription that names the company", async () => {
    const { organizationId } = await subscribedCompany();
    const { organization: target } = await brandSiteFixture();

    for (const id of [target.id, organizationId]) {
      const forged = fake.addSubscription({
        customer: "cus_learner",
        organizationId: id,
        startsAt: new Date(),
      });

      // oxlint-disable-next-line no-await-in-loop -- Each forged subscription is delivered on its own.
      await handleCompanyEvent(companyEvent("checkout.session", forged.id));
    }

    await expect(
      db.$count(
        tables.subscriptions,
        matching.subscriptions({ referenceId: { in: [target.id, organizationId] } }),
      ),
    ).resolves.toBe(1);
  });

  it("reads a paid checkout from Stripe itself, whether its event comes late, twice or never", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;

    const plans = () =>
      db.query.subscriptions.findMany({
        columns: { id: true, status: true, stripeSubscriptionId: true },
        where: { referenceId: organizationId },
      });

    await signInOnSite({ organizationId, role: "owner", user: owner });

    const actor = actorOf(organization, owner);

    const subscribe = subscribeCompany.bind({});

    await expect(isCheckoutUnsaved()).resolves.toBe(false);

    await subscribe?.run(actor);

    // Open, but not paid yet.
    await expect(isCheckoutUnsaved()).resolves.toBe(false);

    const customer = fake.rows.customers[0]!.id;
    const paid = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    Object.assign(fake.rows.checkouts[0]!, { status: "complete", subscription: paid.id });

    await expect(isCheckoutUnsaved()).resolves.toBe(true);
    await expect(plans()).resolves.toStrictEqual([]);

    // Another tab still has the button.
    await expect(subscribe?.run(actor)).resolves.toStrictEqual({
      problem: "alreadySubscribed",
      status: "refused",
    });

    expect(fake.rows.checkouts).toHaveLength(1);

    await expect(confirmCheckout()).resolves.toBe(true);
    await expect(isCheckoutUnsaved()).resolves.toBe(false);

    const saved = await plans();

    expect(saved).toMatchObject([{ status: "active", stripeSubscriptionId: paid.id }]);

    const completed = companyEvent("checkout.session", paid.id);
    await handleCompanyEvent(completed);
    await handleCompanyEvent(completed);

    await expect(plans()).resolves.toStrictEqual(saved);

    await expect(
      db.$count(tables.brandPeriods, eq(tables.brandPeriods.organizationId, organizationId)),
    ).resolves.toBe(1);
  });

  it("never opens a second page to pay when a teammate pays as this owner subscribes", async () => {
    const press = await ownerPress();
    const { organizationId } = press;
    await pressBilling({ ...press, ask: "subscribe" });

    const customer = fake.rows.customers[0]!.id;
    const paid = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    const { list } = fake.client.checkout.sessions;

    vi.spyOn(fake.client.checkout.sessions, "list").mockImplementationOnce(async (input) => {
      const seen = await list(input);
      Object.assign(fake.rows.checkouts[0]!, { status: "complete", subscription: paid.id });
      return seen;
    });

    await pressBilling({ ...press, ask: "subscribe" });

    expect(fake.rows.checkouts).toHaveLength(1);
  });

  it("charges a canceled plan again only from Keep, never from an old Subscribe", async () => {
    const { actor, subscriptionId } = await subscribedCompany();
    const { organizationId, slug, userId } = actor;
    const press = { organizationId, slug, userId };
    await pressBilling({ ...press, ask: "cancel" });

    await expect(pressBilling({ ...press, ask: "subscribe" })).resolves.toStrictEqual({
      problem: "gone",
      status: "refused",
    });

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ cancelAtPeriodEnd: true });

    await expect(pressBilling({ ...press, ask: "resume" })).resolves.toStrictEqual({
      status: "done",
    });

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ cancelAtPeriodEnd: false });
  });

  it("keeps the AI price a plan was sold at when Stripe's changes", async () => {
    const press = await ownerPress();
    const { organizationId } = press;
    await pressBilling({ ...press, ask: "subscribe" });

    const { metadata } = fake.rows.checkouts[0]!.subscription_data as {
      metadata: { aiPriceId: string };
    };

    fake.prices.sellAiAt("300");

    const customer = fake.rows.customers[0]!.id;
    const startsAt = new Date(Date.now() - LIVE_DAYS * MS_PER_DAY);
    const plan = fake.addSubscription({ ...metadata, customer, organizationId, startsAt });
    await handleCompanyEvent(companyEvent("checkout.session", plan.id));

    // Work admitted in one month and charged in the next, with yet another price by then.
    const work = await holdCompanyWork({ costMicros: 50_000, id: organizationId, organizationId });
    const holdId = work.status === "held" ? work.holdId : "";
    fake.prices.sellAiAt("400");
    fake.renew(plan.id);
    await handleCompanyEvent(companyEvent("invoice", plan.id));

    await logAiCall({
      context: { holdId },
      provenance: { ...taskResult(null).provenance, costUsd: 0.05 },
      task: "lesson-content",
    });

    await expect(db.query.brandHolds.findFirst({ where: { id: holdId } })).resolves.toMatchObject({
      heldMicros: 250_000,
      settledMicros: 250_000,
    });
  });

  it("gives a plan from before checkouts named an AI price the one Stripe has, once", async () => {
    const { subscriptionId } = await subscribedCompany();

    await db
      .update(tables.subscriptions)
      .set({ aiPriceMicros: null })
      .where(eq(tables.subscriptions.stripeSubscriptionId, subscriptionId));

    fake.prices.sellAiAt("0.07");
    await handleCompanyEvent(companyEvent("subscription", subscriptionId));
    fake.prices.sellAiAt(null);
    await handleCompanyEvent(companyEvent("subscription", subscriptionId));

    await expect(findPlan(subscriptionId)).resolves.toMatchObject({ aiPriceMicros: 700 });
  });

  it.each([null, "0", "1.00001"])(
    "sells no plan while the AI price in Stripe can't be billed (%s)",
    async (cents) => {
      const press = await ownerPress();
      fake.prices.sellAiAt(cents);

      await expect(pressBilling({ ...press, ask: "subscribe" })).rejects.toThrow(
        "no usable AI price",
      );

      expect(fake.rows.checkouts).toStrictEqual([]);
    },
  );

  it("never breaks Billing when Stripe doesn't answer, and goes on confirming until it does", async () => {
    const { organization, owner } = await brandSiteFixture();
    await signInOnSite({ organizationId: organization.id, role: "owner", user: owner });

    vi.mocked(askBilling).mockRejectedValueOnce(new Error("socket hang up"));

    await expect(isCheckoutUnsaved()).resolves.toBe(false);

    vi.mocked(askBilling).mockRejectedValueOnce(new Error("socket hang up"));

    await expect(confirmCheckout()).rejects.toThrow("socket hang up");
    await expect(confirmCheckout()).resolves.toBe(true);
  });

  it("opens one checkout for two tabs, and refunds a second subscription", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;

    const actor = actorOf(organization, owner);

    const subscribe = subscribeCompany.bind({});
    const [first, second] = await Promise.all([subscribe?.run(actor), subscribe?.run(actor)]);

    expect(first).toMatchObject({ returnTo: expect.stringContaining("checkout.stripe") });
    expect(second).toStrictEqual(first);
    expect(fake.rows.customers).toHaveLength(1);

    // Usage is billed a month later, so it always takes a card, and a code would take it off too.
    expect(fake.rows.checkouts[0]).not.toHaveProperty("allow_promotion_codes");
    expect(fake.rows.checkouts[0]).not.toHaveProperty("payment_method_collection");

    const customer = fake.rows.customers[0]!.id;
    const kept = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    await handleCompanyEvent(companyEvent("checkout.session", kept.id));

    await expect(subscribe?.run(actor)).resolves.toStrictEqual({
      problem: "alreadySubscribed",
      status: "refused",
    });

    const extra = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
    extra.created = Number(kept.created) + 1;
    const completed = companyEvent("checkout.session", extra.id);
    await handleCompanyEvent(completed);
    await handleCompanyEvent(completed);

    expect(fake.rows.refunds).toHaveLength(1);

    await expect(
      db.query.subscriptions.findMany({
        columns: { stripeSubscriptionId: true },
        where: { endedAt: { isNull: true }, referenceId: organizationId },
      }),
    ).resolves.toStrictEqual([{ stripeSubscriptionId: kept.id }]);

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ closedAt: null });
  });
});
