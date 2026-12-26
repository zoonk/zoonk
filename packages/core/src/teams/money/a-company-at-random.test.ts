import { describe, expect, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { MOMENTS, happened } from "../_test-utils/life/happened";
import { toKinds } from "../_test-utils/life/kinds";
import { LIFE_MS, STAFF, expectScript, expectSeed } from "../_test-utils/life/live-part";
import { MAKERS } from "../_test-utils/life/make-life";
import { ONCE_WRONG } from "../_test-utils/life/once-wrong";
import { WRONG_SINCE } from "../_test-utils/life/once-wrong-since";
import { listSeeds } from "../_test-utils/life/seeds";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
const outside = vi.hoisted(() => ({ client: {} as Record<string, unknown>, usdRate: "1" }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => outside.client[key] }),
}));

vi.mock(import("../../companies/money/month-money"), async (load) => ({
  ...(await load()),
  readNewestRate: async (_, currency) => (currency === "usd" ? null : outside.usdRate),
}));

vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => answerBilling(billingAskSchema.parse(input)),
}));

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready", userId: STAFF })),
}));

/** So many lives that each thing that can happen does in one of them. */
const ENOUGH = 120;
const KINDS = [...toKinds(MAKERS), ...MOMENTS];

describe("a company at random", () => {
  // First, so there are lives to count.
  // oxlint-disable-next-line vitest/expect-expect -- `expectSeed` does.
  it.each(listSeeds(1))("is as promised, life %i", (seed) => expectSeed(seed, outside), LIFE_MS);

  // oxlint-disable-next-line vitest/expect-expect -- `expectScript` does.
  it.each([...ONCE_WRONG, ...WRONG_SINCE])(
    "still has them where one was wrong: $name",
    (once) => expectScript(once, outside),
    LIFE_MS,
  );

  // A wide run is in small lots, so it only says how often.
  it.runIf(listSeeds(1).length >= ENOUGH)("has something come of every kind of step", () => {
    const often = Object.fromEntries(KINDS.map((what) => [what, happened.get(what) ?? 0]));

    if (process.env.LIVES) {
      process.stdout.write(`${JSON.stringify(often)}\n`);
    }

    expect(KINDS.filter((what) => !process.env.LIVES && often[what] === 0)).toStrictEqual([]);
  });
});
