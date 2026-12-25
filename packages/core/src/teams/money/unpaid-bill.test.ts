import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownInvoiceEvent } from "../../_test-utils/fake-stripe";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
} from "../../brands/billing/handle-company-event";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { makePlanWorld } from "../_test-utils/plan-world";
import { listTeamsCustomers } from "../staff/list-teams-customers";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

const STAFF = "01a2a55d-0000-7000-8000-000000000001";
const EVERY_ONE = 10_000;

/** Two people in January, whose card was canceled and is refused on the last bill. */
async function refusedCompany() {
  const world = await makePlanWorld();
  const { fake, organizationId } = world;
  stripe.client = fake.client;
  await world.payByCard();
  await world.cancelCard();

  for (const day of ["2027-02-01", "2027-02-02"]) {
    world.at(day);
    // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
    await world.passHour();
  }

  const invoiceId = String(fake.rows.items[0]?.invoice);

  const hear = async (state: Record<string, unknown>) => {
    fake.set("invoices", invoiceId, state);
    await handleCompanyEvent(ownInvoiceEvent(invoiceId));
  };

  const read = async () => {
    const [{ bills }, list] = await Promise.all([
      world.readBill(),
      listTeamsCustomers({ limit: EVERY_ONE, offset: 0, view: "all" }),
    ]);

    const listed =
      list.status === "ready" ? list.customers.find(({ id }) => id === organizationId) : null;

    return {
      late: listed?.needs.flatMap((need) => (need.kind === "late" ? [need.days] : [])),
      unpaid: bills.map(({ isUnpaid }) => isUnpaid),
    };
  };

  return { fake, hear, invoiceId, organizationId, read, world };
}

describe("the last bill of a card's plan, when the card is refused", () => {
  beforeEach(() => {
    vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId: STAFF } as Awaited<
      ReturnType<typeof getStaffSessionUser>
    >);
  });

  afterEach(() => vi.useRealTimers());

  it("says so to its owner and to our team from the first time, until it's paid", async () => {
    const { hear, read, world } = await refusedCompany();

    await hear({ attempt_count: 0, status: "open" });

    await expect(read()).resolves.toStrictEqual({ late: [], unpaid: [false] });

    await hear({ attempt_count: 1 });
    world.at("2027-02-12");
    await hear({ attempt_count: 5 });

    await expect(read()).resolves.toStrictEqual({ late: [10], unpaid: [true] });

    await hear({ status: "paid" });

    await expect(read()).resolves.toStrictEqual({ late: [], unpaid: [false] });
  });

  it("is found by our job when nobody ever told us, as late as it is", async () => {
    const { fake, invoiceId, organizationId, read, world } = await refusedCompany();
    fake.set("invoices", invoiceId, { attempt_count: 5 });
    world.at("2027-02-12");
    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toStrictEqual({ late: [10], unpaid: [true] });
  });

  it("stops asking once our team settles it in Stripe and nobody tells us", async () => {
    const { fake, hear, invoiceId, organizationId, read } = await refusedCompany();
    await hear({ attempt_count: 1, status: "open" });
    fake.set("invoices", invoiceId, { status: "void" });
    await reconcileCompanyBill(organizationId);

    await expect(read()).resolves.toStrictEqual({ late: [], unpaid: [false] });
  });
});
