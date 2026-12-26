import { describe, expect, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { toKinds } from "../_test-utils/life/kinds";
import { happened } from "../_test-utils/life/live";
import { LIFE_MS, STAFF, expectScript, expectSeed } from "../_test-utils/life/live-part";
import { MAKERS } from "../_test-utils/life/make-life";
import { ONCE_WRONG } from "../_test-utils/life/once-wrong";
import { listSeeds } from "../_test-utils/life/seeds";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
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
const KINDS = [...toKinds(MAKERS), "two entries became one"] as const;

describe("a company at random", () => {
  // First, so there are lives to count.
  // oxlint-disable-next-line vitest/expect-expect -- `expectSeed` does.
  it.each(listSeeds(1))("is as promised, life %i", (seed) => expectSeed(seed, stripe), LIFE_MS);

  // oxlint-disable-next-line vitest/expect-expect -- `expectScript` does.
  it.each(ONCE_WRONG)(
    "still has them where one was wrong: $name",
    (once) => expectScript(once, stripe),
    LIFE_MS,
  );

  it.runIf(listSeeds(1).length >= ENOUGH)("has something come of every kind of step", () => {
    if (process.env.LIVES) {
      const often = Object.fromEntries(KINDS.map((what) => [what, happened.get(what) ?? 0]));
      process.stdout.write(`${JSON.stringify(often)}\n`);
    }

    expect(KINDS.filter((what) => !happened.has(what))).toStrictEqual([]);
  });
});
