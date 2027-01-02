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
import { WHAT_IS_RARE } from "../_test-utils/life/what-is-rare";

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

/** So many lives that each thing that can happen does in one of them. */
const ENOUGH = 120;
/** After every seed of the three parts. */
const MORE = 1000;
const KINDS = [...toKinds(MAKERS), ...MOMENTS];

const listMissing = () => KINDS.filter((what) => !happened.has(what));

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

  // oxlint-disable-next-line vitest/expect-expect -- `expectScript` does.
  it(
    "is as promised where what's rare comes",
    () => expectScript({ name: "What's rare", script: WHAT_IS_RARE }, outside),
    LIFE_MS,
  );

  it.runIf(listSeeds(1).length >= ENOUGH)(
    "has something come of every kind of step",
    async () => {
      if (process.env.LIVES) {
        // A wide run only says how often.
        const often = Object.fromEntries(KINDS.map((what) => [what, happened.get(what) ?? 0]));
        process.stdout.write(`${JSON.stringify(often)}\n`);
        return;
      }

      // What's rare may come of none so far, so it lives some more.
      for (let seed = MORE; listMissing().length > 0 && seed < MORE + ENOUGH; seed += 1) {
        // oxlint-disable-next-line no-await-in-loop -- One after another, as the others.
        await expectSeed(seed, outside);
      }

      expect(listMissing()).toStrictEqual([]);
    },
    2 * LIFE_MS,
  );
});
