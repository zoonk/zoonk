import { db, eq, foundRow, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeStripe } from "../../_test-utils/fake-stripe";
import { setMoney, startPaying } from "../_test-utils/paying-team";
import { makeCompany, makeTeamsWorld } from "../_test-utils/teams-world";
import { oweTeamsBillNotices } from "./owe-bill-notices";
import { readTeamsBillFacts } from "./read-bill-facts";
import { openTeamsCheckout } from "./teams-checkout";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

let fake: ReturnType<typeof createFakeStripe>;

function ask(organizationId: string, page?: string) {
  return openTeamsCheckout({
    email: "owner@finch.example",
    locale: "pt",
    organizationId,
    page,
    words: "R$19 por pessoa",
  });
}

describe(openTeamsCheckout, () => {
  beforeEach(async () => {
    await setMoney();
    fake = createFakeStripe();
    stripe.client = fake.client;
  });

  it("charges a company in Brazil in reais, by card, at the price it was shown, once for two tabs", async () => {
    const { db: database, organizationId } = await makeCompany();
    await database.update(tables.teamsCompanies).set({ country: "BR" });

    const [first, second] = await Promise.all([ask(organizationId), ask(organizationId)]);

    expect(first).toStrictEqual(second);

    expect(fake.rows.customers).toHaveLength(1);

    expect(fake.rows.checkouts).toMatchObject([
      {
        allowed_payment_method_types: ["card"],
        currency: "brl",
        custom_text: { submit: { message: "R$19 por pessoa" } },
        subscription_data: { metadata: { kind: "company", organizationId, personCents: "1900" } },
      },
    ]);
  });

  it("comes back to the page that asked, and never to another company's or another site", async () => {
    const [mine, forged] = await Promise.all([makeCompany(), makeCompany()]);

    const [myAddress, forgedAddress] = await Promise.all(
      [mine, forged].map(async ({ db: database }) => {
        const { address } = foundRow(await database.query.teamsCompanies.findFirst());
        return address;
      }),
    );

    await ask(mine.organizationId, "/send?training=1");
    await ask(forged.organizationId, "/../../c/finch-home/settings");

    const back = fake.rows.checkouts.map(({ success_url: url }) => new URL(String(url)));

    expect(back.map(({ pathname, search }) => pathname + search)).toStrictEqual([
      `/c/${myAddress}/send?training=1&paid=1`,
      `/c/${forgedAddress}?paid=1`,
    ]);
  });

  it("opens none beside a plan, or once the company closed", async () => {
    const paying = await makeCompany();
    await startPaying(paying);
    const closed = await makeCompany();
    await closed.db.teamsCompany.updateMany({ data: { closedAt: new Date() }, where: {} });

    await expect(ask(paying.organizationId)).resolves.toMatchObject({ status: "refused" });
    await expect(ask(closed.organizationId)).resolves.toMatchObject({ status: "refused" });
    expect(fake.rows.checkouts).toHaveLength(0);
  });
});

describe(oweTeamsBillNotices, () => {
  it("tells the owners alone, once, and says nothing of a card that was paid since", async () => {
    const { db: database, organizationId, people } = await makeTeamsWorld({ isPaid: false });
    const { id } = await startPaying({ db: database, organizationId });

    const period = foundRow(await db.query.brandPeriods.findFirst({ where: { organizationId } }));
    await db.insert(tables.brandBillNotices).values({ kind: "paymentFailed", periodId: period.id });

    await oweTeamsBillNotices(organizationId);
    await oweTeamsBillNotices(organizationId);

    await expect(database.query.teamsMessages.findMany()).resolves.toMatchObject([
      { about: "paymentFailed", kind: "bill", personId: people.victor.id },
    ]);

    const read = () =>
      readTeamsBillFacts({ now: new Date(), organizationId, what: "paymentFailed" });

    await expect(read()).resolves.toBeNull();

    await db
      .update(tables.subscriptions)
      .set({ status: "past_due" })
      .where(eq(tables.subscriptions.id, id));

    await expect(read()).resolves.toMatchObject({ currency: "usd", what: "paymentFailed" });
  });
});
