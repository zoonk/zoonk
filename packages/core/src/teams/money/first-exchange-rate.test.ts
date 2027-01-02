import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { createFakeStripe } from "../../_test-utils/fake-stripe";
import { setMoney } from "../_test-utils/paying-team";
import { makeCompany } from "../_test-utils/teams-world";
import { openTeamsCheckout } from "./teams-checkout";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

const BANK_RATES = `<Cube time='2026-12-23'>
  <Cube currency='USD' rate='1.10'/><Cube currency='BRL' rate='6.05'/>
  <Cube currency='GBP' rate='0.85'/><Cube currency='MXN' rate='22.0'/></Cube>`;

// `vitest.config.mts` runs this file by itself, since every company's bills read these rates.
describe(openTeamsCheckout, () => {
  it("reads the first exchange rate itself, in the hour before our job stored one", async () => {
    const { organizationId } = await makeCompany({ country: "GB", timeZone: "Europe/London" });
    const fake = createFakeStripe();
    stripe.client = fake.client;
    const bank = vi.spyOn(globalThis, "fetch");

    const ask = () =>
      openTeamsCheckout({
        email: "owner@finch.example",
        locale: "en",
        organizationId,
        words: "£4 for each person",
      });

    // Only its own is missing: another currency's rate mustn't count for it.
    await setMoney();
    await db.delete(tables.exchangeRates).where(eq(tables.exchangeRates.currency, "gbp"));

    try {
      bank.mockRejectedValueOnce(new Error("The bank didn't answer"));

      await expect(ask()).resolves.toStrictEqual({ problem: "gone", status: "refused" });

      bank.mockResolvedValueOnce(new Response(BANK_RATES));

      await expect(ask()).resolves.toMatchObject({ status: "done" });

      expect(fake.rows.checkouts).toMatchObject([{ currency: "gbp" }]);
    } finally {
      await setMoney();
    }
  });
});
