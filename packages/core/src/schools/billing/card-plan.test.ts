import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { agreed } from "../../_test-utils/agreed-contract";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { createFakeStripe } from "../../_test-utils/fake-stripe";
import { signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import { stripe } from "../../_test-utils/stripe-client-here";
import { makeOneSchool } from "../_test-utils/one-school";
import { dayAgo } from "../_test-utils/plan-end";
import { signInToSchool } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { readSchoolFacts } from "../access/school-facts";
import { recordSecondStep } from "../access/second-step";
import { findAiPayment } from "../ai/ai-payment";
import { findPayment } from "../content/content-payment";
import { seeContract } from "../plans/see-contract";
import { giveSchoolPlan } from "../staff/give-school-plan";
import { makeNextYear } from "../years/next-year";
import { openSchoolYear } from "../years/open-and-close";
import { countBilled } from "./card-plan";
import { findRunning } from "./change-card-plan";
import { changeSchoolPlan } from "./change-plan";
import { readBill } from "./read-bill";
import { beginTrial } from "./start-trial";
import { handleSchoolEvent, tendSchoolBill } from "./sync-card-plan";
import { tellTrialEnding } from "./tell-trial-ending";
import { tendCardPlan } from "./tend-card-plan";
import type Stripe from "stripe";

// Stripe is an external service; what we save of it is real.
vi.mock("@zoonk/auth/stripe/client", () => import("../../_test-utils/stripe-client-here"));

vi.mock("./ask-bill", () => import("../../_test-utils/ask-bill-here"));

const STUDENTS = [
  ["Ava", "Moss"],
  ["Ben", "Ito"],
] as const;

const DAYS_A_MONTH = 30;
const TRIAL_DAYS = 30;

let fake: ReturnType<typeof createFakeStripe>;

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * MS_PER_DAY);
}

const toSeconds = (date: Date) => Math.floor(date.getTime() / 1000);

/** A school, in Oregon unless said, with its principal signed in, past the second step. */
async function makeSchool({
  place = "US-OR",
  students = STUDENTS as readonly (readonly [string, string])[],
} = {}) {
  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students, subjects: ["math"] }],
    contract: null,
    place,
  });

  const { user, userId } = foundRow(
    await db.query.schoolLogins.findFirst({
      where: { schoolId: school.schoolId },
      with: { user: true },
    }),
  );

  await recordSecondStep({ sessionId: await signInToSchool(user), userId });
  return school;
}

type What = Parameters<typeof changeSchoolPlan>[0]["sent"]["what"];

function change(schoolId: string, what: What, plan?: "school" | "schoolAndLessons") {
  return changeSchoolPlan({ language: "en", sent: { plan, schoolId, what } });
}

/** At the month's price the page showed. */
function addLessons(schoolId: string, monthly: number) {
  return changeSchoolPlan({ language: "en", sent: { monthly, schoolId, what: "addLessons" } });
}

/** What opening it does. */
async function begin(schoolId: string, person?: { email: string; id: string; name: string }) {
  const opener = person ?? (await userFixture());
  await db.transaction((tx) => beginTrial(tx, { person: opener, schoolId }));
}

/** A trial with five days left. */
const aboutEnding = (schoolId: string) => ({
  email: "dana@zoonk.test",
  endsOn: getIsoDay({ now: daysFromNow(5), timeZone: "UTC" }),
  id: schoolId,
  schoolId,
});

function hear(subscriptionId: string) {
  const event = { data: { object: { id: subscriptionId, object: "subscription" } } };
  return handleSchoolEvent(event as unknown as Stripe.Event);
}

function getCheckout() {
  const checkout = fake.rows.checkouts.at(-1);

  if (!checkout) {
    throw new Error("No checkout was opened");
  }

  return checkout;
}

async function pay(schoolId: string, plan: "school" | "schoolAndLessons" = "schoolAndLessons") {
  await expect(change(schoolId, "checkout", plan)).resolves.toMatchObject({ status: "ready" });

  const subscriptionId = fake.payCheckout(getCheckout().id);
  await hear(subscriptionId);
  return subscriptionId;
}

async function getPlan(schoolId: string) {
  const facts = await readSchoolFacts(schoolId);
  return facts?.plan;
}

/** A moment's day by the school's own clock. */
async function toDay(schoolId: string, now: Date): Promise<string> {
  const { timeZone } = foundRow(await db.query.schools.findFirst({ where: { id: schoolId } }));
  return getIsoDay({ now, timeZone });
}

function readItems(subscriptionId: string) {
  const row = fake.rows.subscriptions.find(({ id }) => id === subscriptionId);

  const items = row?.items as { data: { price: { unit_amount: number }; quantity: number }[] };
  return items.data;
}

/** Moves a paid month so it started that many days ago. */
function startMonth(subscriptionId: string, daysAgo: number, data: Record<string, unknown> = {}) {
  const [item] = readItems(subscriptionId);

  fake.set("subscriptions", subscriptionId, {
    items: {
      data: [
        {
          ...item,
          current_period_end: toSeconds(daysFromNow(DAYS_A_MONTH - daysAgo)),
          current_period_start: toSeconds(daysFromNow(-daysAgo)),
        },
      ],
    },
    ...data,
  });
}

describe("a school that pays by card", () => {
  beforeEach(() => {
    fake = createFakeStripe();
    stripe.client = fake.client;
    // Without a key, prices are made up and Stripe is never asked.
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_key");
    onTestFinished(() => void vi.unstubAllEnvs());
    vi.mocked(sendEmail).mockClear();
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("tries everything for 30 days, once, from the day it opens", async () => {
    const { schoolId } = await makeSchool();

    await Promise.all([begin(schoolId), begin(schoolId)]);

    const plan = await getPlan(schoolId);

    expect(plan).toMatchObject({ isTrial: true, name: "schoolAndLessons", state: "active" });
    expect(Number(plan?.endsAt)).toBeGreaterThan(Number(daysFromNow(TRIAL_DAYS - 1)));
    expect(Number(plan?.endsAt)).toBeLessThan(Number(daysFromNow(TRIAL_DAYS + 1)));

    await expect(
      db.$count(tables.subscriptions, matching.subscriptions({ referenceId: schoolId })),
    ).resolves.toBe(1);
  });

  it("tries nothing more when our team confirmed another as the same school", async () => {
    const [one, again] = [await makeSchool(), await makeSchool()];
    await begin(one.schoolId);

    const official = foundRow(
      await db
        .insert(tables.officialSchools)
        .values({
          authority: "Test",
          name: "Quill",
          number: randomUUID(),
          place: "US-OR",
          searchName: "quill",
        })
        .returning(),
    );

    const setOfficial = (id: string, confirmedAt: Date | null) =>
      db
        .update(tables.schools)
        .set({ confirmedAt, officialSchoolId: official.id })
        .where(eq(tables.schools.id, id));

    await setOfficial(one.schoolId, new Date());
    await setOfficial(again.schoolId, null);
    await begin(again.schoolId);

    await expect(getPlan(again.schoolId)).resolves.toMatchObject({ state: "readOnly" });
    // It can still pick a plan the same day, before it has any students.
    await expect(change(again.schoolId, "checkout")).resolves.toMatchObject({ status: "ready" });
  });

  it("says once, in its last week, what each plan costs, and nothing to whoever picked one", async () => {
    const [waits, paid] = [await makeSchool(), await makeSchool()];
    await begin(waits.schoolId);
    await begin(paid.schoolId);
    await pay(paid.schoolId);

    await tellTrialEnding(aboutEnding(paid.schoolId));

    expect(sendEmail).not.toHaveBeenCalled();

    await tellTrialEnding(aboutEnding(waits.schoolId));
    await tellTrialEnding(aboutEnding(waits.schoolId));

    expect(sendEmail).toHaveBeenCalledOnce();

    expect(JSON.stringify(vi.mocked(sendEmail).mock.calls)).toMatch(/\$6 a month.*\$14/u);
  });

  it("pays for its students when the trial ends, and keeps every day of it", async () => {
    const { schoolId } = await makeSchool();
    await begin(schoolId);
    const trial = await getPlan(schoolId);

    await expect(askSchool(seeContract, { schoolId })).resolves.toMatchObject({
      data: { firstChargeOn: await toDay(schoolId, trial?.endsAt ?? new Date(0)) },
    });

    const subscriptionId = await pay(schoolId);

    expect(getCheckout()).toMatchObject({
      line_items: [
        // Two students pay for two, whoever sends what.
        { quantity: 2 },
      ],
      subscription_data: {
        metadata: { organizationId: schoolId, plan: "schoolAndLessons", students: "2" },
        trial_end: toSeconds(trial?.endsAt ?? new Date(0)),
      },
    });

    await expect(getPlan(schoolId)).resolves.toMatchObject({
      endsAt: null,
      isTrial: true,
      state: "active",
    });

    // The first bill fails for two weeks, and the plan ends like any other.
    startMonth(subscriptionId, 1, { status: "past_due" });
    await tendSchoolBill(schoolId);
    await tendSchoolBill(schoolId);

    expect(sendEmail).toHaveBeenCalledOnce();
    await expect(getPlan(schoolId)).resolves.toMatchObject({ state: "active" });

    startMonth(subscriptionId, 14);

    await db
      .update(tables.subscriptions)
      .set({ startedAt: daysFromNow(-TRIAL_DAYS - 14) })
      .where(eq(tables.subscriptions.stripeSubscriptionId, subscriptionId));

    await tendSchoolBill(schoolId);

    await expect(getPlan(schoolId)).resolves.toMatchObject({ state: "notice" });

    const bill = fake.rows.subscriptions.at(-1)?.latest_invoice;

    if (typeof bill !== "string") {
      throw new TypeError("The plan has no bill");
    }

    // The bill nobody paid can't be paid anymore, since it would buy nothing.
    fake.set("invoices", bill, { status: "open" });
    await tendSchoolBill(schoolId);

    expect(fake.rows.invoices.find(({ id }) => id === bill)).toMatchObject({ status: "void" });

    // And they come back, another day.
    fake.set("subscriptions", subscriptionId, { ended_at: toSeconds(daysFromNow(-1)) });
    await pay(schoolId, "school");

    expect(getCheckout().subscription_data).not.toHaveProperty("trial_end");

    await expect(getPlan(schoolId)).resolves.toMatchObject({ name: "school", state: "active" });
  });

  it("waits two days for its first payment when less of a trial is left, with everything until then", async () => {
    const { schoolId } = await makeSchool();
    await begin(schoolId);

    await db
      .update(tables.organizationContracts)
      .set({ endsOn: dayAgo(0) })
      .where(eq(tables.organizationContracts.organizationId, schoolId));

    await expect(askSchool(seeContract, { schoolId })).resolves.toMatchObject({
      data: { firstChargeOn: await toDay(schoolId, new Date(Date.now() + 49 * MS_PER_HOUR)) },
    });

    await pay(schoolId, "school");

    const { trial_end: until } = getCheckout().subscription_data as { trial_end: number };

    // Stripe takes nothing closer than two days.
    expect(until).toBeGreaterThan(toSeconds(daysFromNow(2)));

    await expect(getPlan(schoolId)).resolves.toMatchObject({
      isTrial: true,
      name: "schoolAndLessons",
    });
  });

  it("leaves whoever added a card to one school the rest of their trial for the next", async () => {
    const { schoolId } = await makeSchool();

    const { user } = foundRow(
      await db.query.schoolLogins.findFirst({ where: { schoolId }, with: { user: true } }),
    );

    await begin(schoolId, user);
    const until = (await getPlan(schoolId))?.endsAt;
    await pay(schoolId, "school");

    const { schoolId: nextId } = await makeSchool();
    await begin(nextId, user);

    await expect(getPlan(nextId)).resolves.toMatchObject({ endsAt: until, isTrial: true });
  });

  it("is never given another plan by our team while its card pays, also after a trial", async () => {
    const { schoolId } = await makeSchool();
    await begin(schoolId);
    await pay(schoolId);
    await signInStaffWithPasskey();

    const day = (daysAgo: number) => toIsoDay(dayAgo(daysAgo));
    const sent = agreed({ terms: { endsOn: day(-364), startsOn: day(-1) } });

    await expect(giveSchoolPlan({ schoolId, sent })).resolves.toMatchObject({
      plans: [{ isCard: true }],
      status: "paidByCard",
    });
  });

  it("is held to its trial's amounts until its card pays a first month", async () => {
    const { schoolId } = await makeSchool();
    await begin(schoolId);
    const trialId = (await getPlan(schoolId))?.subscriptionId;
    const subscriptionId = await pay(schoolId);

    const readSpending = async () => {
      const school = foundRow([await readSchoolFacts(schoolId)].filter((one) => one !== null));
      const now = new Date();

      const [ai, content] = await Promise.all([
        findAiPayment({ now, school }),
        findPayment({ now, school }),
      ]);

      return { ai, content };
    };

    const trying = await readSpending();

    expect(trying).toMatchObject({
      ai: { payer: "trial", planId: trialId },
      content: { payer: "trial", subscriptionId: trialId },
    });

    const invoiceId = fake.rows.subscriptions.at(-1)?.latest_invoice as string;
    fake.set("invoices", invoiceId, { payments: { data: [] }, status: "open" });
    startMonth(subscriptionId, 1, { status: "past_due" });
    await hear(subscriptionId);

    await expect(getPlan(schoolId)).resolves.toMatchObject({ isTrial: false, isUnpaid: true });
    await expect(readSpending()).resolves.toStrictEqual(trying);

    fake.set("invoices", invoiceId, { status: "paid" });
    startMonth(subscriptionId, 1, { status: "active" });
    await hear(subscriptionId);

    await expect(readSpending()).resolves.toMatchObject({
      ai: { limits: [], payer: "contract" },
      content: { payer: "contract" },
    });
  });

  it("has everything until its trial's last day, whatever it picked for after", async () => {
    const { schoolId } = await makeSchool();
    await begin(schoolId);
    await pay(schoolId, "school");

    await expect(getPlan(schoolId)).resolves.toMatchObject({
      isTrial: true,
      name: "schoolAndLessons",
    });

    await expect(readBill(schoolId)).resolves.toMatchObject({ running: { plan: "school" } });
  });

  it("pays once for a child who has a place in this year and in the next", async () => {
    const school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: STUDENTS, subjects: ["math"] },
        { grade: "7", name: "7A", students: [], subjects: ["math"] },
      ],
    });

    const next = await changeSchool(makeNextYear, {
      groups: [
        { classId: school.classId("6A"), gradeKey: "6", to: { classId: school.classId("7A") } },
      ],
      yearId: school.yearId,
    });

    vi.useFakeTimers({ now: new Date("2027-07-20T12:00:00Z"), toFake: ["Date"] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    await school.signInAgain();

    await expect(
      changeSchool(openSchoolYear, { yearId: next.status === "ready" ? next.data.yearId : "" }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(countBilled(school.schoolId)).resolves.toBe(STUDENTS.length);
  });

  it("counts its students again only when its next bill is about to come, and sends no word of it", async () => {
    const students = Array.from({ length: 200 }, (_, index) => [`S${index}`, "Quill"] as const);
    const school = await makeSchool({ students });
    const subscriptionId = await pay(school.schoolId, "school");

    expect(readItems(subscriptionId)).toMatchObject([{ quantity: 200 }]);

    const countPaidFor = () =>
      db.query.subscriptions
        .findFirst({ where: { stripeSubscriptionId: subscriptionId } })
        .then((row) => foundRow(row).seats);

    await expect(countPaidFor()).resolves.toBe(200);

    await school.within((database) =>
      database
        .update(tables.enrollments)
        .set({ endsOn: daysFromNow(-3) })
        .where(eq(tables.enrollments.id, school.enrollmentId(["S0", "Quill"]))),
    );

    startMonth(subscriptionId, 20);
    await tendSchoolBill(school.schoolId);

    expect(readItems(subscriptionId)).toMatchObject([{ quantity: 200 }]);
    expect(sendEmail).not.toHaveBeenCalled();

    // Stopped for its last day and then kept, it still pays for who studies there.
    startMonth(subscriptionId, 29, { cancel_at_period_end: true });
    await tendSchoolBill(school.schoolId);

    expect(readItems(subscriptionId)).toMatchObject([{ quantity: 199 }]);

    expect(sendEmail).not.toHaveBeenCalled();
    await expect(countPaidFor()).resolves.toBe(200);
  });

  it("has a month's students for what's written, and can add lessons, only once that month is paid", async () => {
    const { schoolId } = await makeSchool();
    const subscriptionId = await pay(schoolId, "school");

    const seats = () =>
      db.query.subscriptions
        .findFirst({ where: { stripeSubscriptionId: subscriptionId } })
        .then((row) => foundRow(row).seats);

    const bill = fake.rows.subscriptions.at(-1)?.latest_invoice;

    if (typeof bill !== "string") {
      throw new TypeError("The plan has no bill");
    }

    // The next month starts, and Stripe takes about an hour to charge it.
    fake.set("invoices", bill, { status: "draft" });
    startMonth(subscriptionId, 1);
    await hear(subscriptionId);

    await expect(seats()).resolves.toBe(0);
    await expect(readBill(schoolId)).resolves.toMatchObject({ running: { upgrade: null } });
    await expect(addLessons(schoolId, 1400)).resolves.toMatchObject({ status: "refused" });

    fake.set("invoices", bill, { status: "paid" });
    await hear(subscriptionId);

    await expect(seats()).resolves.toBe(STUDENTS.length);
  });

  it("gets its money back for a second plan, paid twice or beside one our team gave", async () => {
    const { schoolId } = await makeSchool();
    await change(schoolId, "checkout", "school");
    const [one, two] = [getCheckout().id, getCheckout().id];
    const first = fake.payCheckout(one);
    const second = fake.payCheckout(two);
    await Promise.all([hear(first), hear(second)]);

    const ended = fake.rows.subscriptions.filter((row) => row.ended_at);

    expect(ended).toHaveLength(1);
    expect(fake.rows.refunds).toMatchObject([{ amount: 600 }]);

    await expect(change(schoolId, "checkout")).resolves.toStrictEqual({
      reason: "hasPlan",
      status: "refused",
    });

    await expect(
      db.$count(
        tables.subscriptions,
        matching.subscriptions({ endedAt: { isNull: true }, referenceId: schoolId }),
      ),
    ).resolves.toBe(1);
  });

  it("stops at the end of what it paid, and goes on if it changes its mind", async () => {
    const { schoolId } = await makeSchool();
    const subscriptionId = await pay(schoolId);

    await expect(change(schoolId, "stop")).resolves.toMatchObject({ status: "ready" });

    expect(fake.rows.subscriptions).toMatchObject([
      { cancel_at_period_end: true, id: subscriptionId },
    ]);

    await expect(change(schoolId, "stop")).resolves.toMatchObject({ status: "refused" });
    await expect(change(schoolId, "renewAgain")).resolves.toMatchObject({ status: "ready" });
    expect(fake.rows.subscriptions).toMatchObject([{ cancel_at_period_end: false }]);

    // Stopped again, and another plan is agreed for the day after.
    await change(schoolId, "stop");
    const end = daysFromNow(DAYS_A_MONTH);
    fake.set("subscriptions", subscriptionId, { cancel_at: toSeconds(end) });
    await hear(subscriptionId);

    await contractFixture({
      endsOn: dayAgo(-DAYS_A_MONTH * 2),
      organizationId: schoolId,
      price: 120_000n,
      product: "schools",
      startsOn: dayAgo(-DAYS_A_MONTH - 1),
    });

    await expect(change(schoolId, "renewAgain")).resolves.toStrictEqual({
      reason: "hasPlan",
      status: "refused",
    });

    expect(fake.rows.subscriptions).toMatchObject([{ cancel_at_period_end: true }]);
  });

  it("says once, a week before, that its trial's card is about to pay for the first time", async () => {
    const { schoolId } = await makeSchool();
    await begin(schoolId);
    const subscriptionId = await pay(schoolId);

    const endTrialIn = (days: number) => startMonth(subscriptionId, DAYS_A_MONTH - days);

    endTrialIn(8);
    await tendSchoolBill(schoolId);

    expect(sendEmail).not.toHaveBeenCalled();

    endTrialIn(6);
    await tendSchoolBill(schoolId);
    await tendSchoolBill(schoolId);

    expect(sendEmail).toHaveBeenCalledOnce();
  });

  it("keeps the price it subscribed at when Stripe's changes, and a new school pays the new one", async () => {
    const before = await makeSchool({ place: "BR-SC" });
    const subscriptionId = await pay(before.schoolId, "school");
    fake.prices.sell("schools_school_monthly", { brl: 900, usd: 500 });
    const after = await makeSchool({ place: "BR-SC" });
    await pay(after.schoolId, "school");

    startMonth(subscriptionId, 29);
    await tendSchoolBill(before.schoolId);

    await expect(readBill(before.schoolId)).resolves.toMatchObject({
      running: { amount: 800, currency: "brl", next: { amount: 800 }, perStudent: 400 },
    });

    await expect(readBill(after.schoolId)).resolves.toMatchObject({
      running: { amount: 1800, currency: "brl", perStudent: 900 },
    });
  });

  it("adds lessons at what they cost now, in the money it already pays", async () => {
    const { schoolId } = await makeSchool({ place: "BR-SC" });
    await pay(schoolId, "school");
    fake.prices.sell("schools_lessons_monthly", { brl: 1500, usd: 800 });

    await expect(readBill(schoolId)).resolves.toMatchObject({
      running: { amount: 800, upgrade: { dueNow: 2200, monthly: 3000 } },
    });

    // The price somebody read before it changed is never paid as another.
    await expect(addLessons(schoolId, 2400)).resolves.toMatchObject({ reason: "notYours" });
    await expect(readBill(schoolId)).resolves.toMatchObject({ running: { plan: "school" } });

    await expect(addLessons(schoolId, 3000)).resolves.toMatchObject({ status: "ready" });

    await expect(readBill(schoolId)).resolves.toMatchObject({
      running: { amount: 3000, currency: "brl", plan: "schoolAndLessons" },
    });
  });

  it("keeps the lessons somebody added while its students were being counted", async () => {
    const school = await makeSchool();
    const subscriptionId = await pay(school.schoolId, "school");

    await school.within((database) =>
      database
        .update(tables.enrollments)
        .set({ endsOn: daysFromNow(-3) })
        .where(eq(tables.enrollments.id, school.enrollmentId(STUDENTS[0]))),
    );

    startMonth(subscriptionId, 29);

    // The count had read the old plan by the time the lessons were added.
    const old = foundRow([await findRunning(school.schoolId)].filter((one) => one !== null));

    await expect(addLessons(school.schoolId, 1400)).resolves.toMatchObject({ status: "ready" });

    await tendCardPlan(old);
    await hear(subscriptionId);

    await expect(readBill(school.schoolId)).resolves.toMatchObject({
      running: { amount: 700, plan: "schoolAndLessons", students: 1 },
    });
  });

  it("pays in dollars, on its page and in the checkout, where Stripe has no price of the country's", async () => {
    const { schoolId } = await makeSchool({ place: "MX" });
    await begin(schoolId);

    await expect(askSchool(seeContract, { schoolId })).resolves.toMatchObject({
      data: {
        offers: [
          { amount: 600, currency: "usd", perStudent: 300, plan: "school" },
          { amount: 1400, currency: "usd", perStudent: 700, plan: "schoolAndLessons" },
        ],
      },
    });

    await pay(schoolId);

    expect(getCheckout()).toMatchObject({ currency: "usd" });
  });

  it("shows its plan and nothing to pick while Stripe doesn't answer", async () => {
    const { schoolId } = await makeSchool();
    await begin(schoolId);

    stripe.client = {
      ...fake.client,
      prices: { list: () => Promise.reject(new Error("Stripe is down")) },
    };

    await expect(askSchool(seeContract, { schoolId })).resolves.toMatchObject({
      data: { offers: null, plan: "schoolAndLessons" },
      status: "ready",
    });
  });

  it("pays for one while nobody is in it yet", async () => {
    const { schoolId } = await makeSchool({ students: [] });
    await pay(schoolId);

    expect(getCheckout().line_items).toMatchObject([{ quantity: 1 }]);
  });

  it("believes no subscription that only says it's a school's, and nobody without its money", async () => {
    const [mine, theirs] = [await makeSchool(), await makeSchool()];
    const subscriptionId = await pay(theirs.schoolId);

    fake.set("subscriptions", subscriptionId, {
      metadata: {
        kind: "school",
        organizationId: mine.schoolId,
        plan: "schoolAndLessons",
        students: "2",
      },
    });

    await hear(subscriptionId);

    await expect(getPlan(mine.schoolId)).resolves.toMatchObject({ state: "none" });

    await signInToSchool(await userFixture());

    await expect(change(mine.schoolId, "checkout")).resolves.toStrictEqual({ status: "notFound" });
  });
});
