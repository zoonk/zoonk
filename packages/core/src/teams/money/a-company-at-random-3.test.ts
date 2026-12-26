import { describe, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { LIFE_MS, STAFF, expectSeed } from "../_test-utils/life/live-part";
import { listSeeds } from "../_test-utils/life/seeds";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
const outside = vi.hoisted(() => ({ client: {} as Record<string, unknown>, usdRate: "1" }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy(
    {},
    {
      get: (_, key: string) => {
        // It never answers in the same moment it's asked.
        vi.setSystemTime(Date.now() + 1);
        return outside.client[key];
      },
    },
  ),
}));

vi.mock(import("../../companies/money/month-money"), async (load) => ({
  ...(await load()),
  ensureRate: async () => true,
  readNewestRate: async (_, currency) => (currency === "usd" ? null : outside.usdRate),
}));

vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => {
    // Nor does our own API.
    vi.setSystemTime(Date.now() + 1);
    return answerBilling(billingAskSchema.parse(input));
  },
}));

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready", userId: STAFF })),
}));

describe("a company at random, another part", () => {
  // oxlint-disable-next-line vitest/expect-expect -- `expectSeed` does.
  it.each(listSeeds(3))("is as promised, life %i", (seed) => expectSeed(seed, outside), LIFE_MS);
});
