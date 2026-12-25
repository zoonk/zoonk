import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { expectRandomWalk } from "../_test-utils/random-plan";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => answerBilling(billingAskSchema.parse(input)),
}));

vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready", userId: STAFF })),
}));

const WALK_MS = 60_000;
const STAFF = "01a2a55d-0000-7000-8000-000000000001";

/**
 * Enough for every run of the tests. After changing how a plan is agreed, ended or charged, walk hundreds:
 * `WALKS=300 WALK_FROM=1000 pnpm exec vitest run src/teams/money/random-changes.test.ts`
 */
const COUNT = Number(process.env.WALKS ?? 30);
const FIRST = Number(process.env.WALK_FROM ?? 1);

describe("a company's plan, changed in any order", () => {
  beforeEach(() => {
    vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId: STAFF } as Awaited<
      ReturnType<typeof getStaffSessionUser>
    >);
  });

  afterEach(() => vi.useRealTimers());

  // oxlint-disable-next-line vitest/expect-expect -- `expectRandomWalk` expects.
  it.each(Array.from({ length: COUNT }, (_, index) => FIRST + index))(
    "is open, billed and asked for the same days, walk %i",
    (seed) => expectRandomWalk(seed, stripe),
    WALK_MS,
  );
});
