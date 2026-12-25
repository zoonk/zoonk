import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { listEndingCases, nameEndingCase } from "../_test-utils/ending-cases";
import { expectEnding } from "../_test-utils/walk-ending";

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

const STAFF = "01a2a55d-0000-7000-8000-000000000001";

/** A prime, so it falls on another value of each column every time. */
const STEP = 13;

/** `ENDINGS=2/4` walks the second of four parts of all of them. */
const [part, parts] = (process.env.ENDINGS ?? "").split("/").map(Number);

const cases = listEndingCases().filter((_, index) =>
  parts ? index % parts === (part ?? 0) % parts : index % STEP === 0,
);

describe("a plan that ends as people come and go", () => {
  beforeEach(() => {
    vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId: STAFF } as Awaited<
      ReturnType<typeof getStaffSessionUser>
    >);
  });

  afterEach(() => vi.useRealTimers());

  // oxlint-disable-next-line vitest/expect-expect -- `expectEnding` expects.
  it.each(cases.map((one) => [nameEndingCase(one), one] as const))(
    "%s",
    (_, one) => expectEnding(one, stripe),
    30_000,
  );
});
