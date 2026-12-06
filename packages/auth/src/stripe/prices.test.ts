import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStripePriceTable } from "./prices";

const { mockList } = vi.hoisted(() => ({ mockList: vi.fn() }));

vi.mock("stripe", () => ({
  default: class MockStripe {
    prices = { list: mockList };
  },
}));

describe(getStripePriceTable, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prices every lookup key in every currency from one Stripe request", async () => {
    mockList.mockResolvedValue({
      data: [
        {
          currency: "usd",
          currency_options: { brl: { unit_amount: 2990 } },
          lookup_key: "plus_monthly",
          unit_amount: 999,
        },
        { currency: "usd", currency_options: {}, lookup_key: "plus_yearly", unit_amount: 9999 },
      ],
    });

    const result = await getStripePriceTable(["plus_monthly", "plus_yearly"], ["usd", "BRL"]);

    expect(mockList).toHaveBeenCalledOnce();

    expect(result).toStrictEqual({
      plus_monthly: {
        brl: { amount: 2990, currency: "brl" },
        usd: { amount: 999, currency: "usd" },
      },
      plus_yearly: {
        brl: { amount: 9999, currency: "usd" },
        usd: { amount: 9999, currency: "usd" },
      },
    });
  });

  it("does not contact Stripe during E2E tests", async () => {
    vi.stubEnv("E2E_TESTING", "true");

    const result = await getStripePriceTable(["plus_monthly"], ["usd", "brl"]);

    expect(result).toStrictEqual({});
    expect(mockList).not.toHaveBeenCalled();
  });

  it("lists no prices in a local run without a Stripe key", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "development");
    vi.stubEnv("STRIPE_SECRET_KEY", "");

    const result = await getStripePriceTable(["plus_monthly"], ["usd", "brl"]);

    expect(result).toStrictEqual({});
    expect(mockList).not.toHaveBeenCalled();
  });
});
