import { beforeEach, describe, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { asStaff } from "../_test-utils/as-staff";
import { listLastDayCases, nameLastDayCase } from "../_test-utils/last-day-cases";
import { expectLastDay } from "../_test-utils/walk-last-day";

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

const STAFF = "01a2a55d-0000-7000-8000-000000000001";

/** A prime, so it falls on another value of each column every time. */
const STEP = 31;

/** `LAST_DAYS=2/6` walks the second of six parts of all of them. */
const [part, parts] = (process.env.LAST_DAYS ?? "").split("/").map(Number);

const cases = listLastDayCases().filter((_, index) =>
  parts ? index % parts === (part ?? 0) % parts : index % STEP === 0,
);

describe("a last day that passes as something else happens", () => {
  beforeEach(() => asStaff(STAFF));

  // oxlint-disable-next-line vitest/expect-expect -- `expectLastDay` expects.
  it.each(cases.map((one) => [nameLastDayCase(one), one] as const))(
    "%s",
    (_, one) => expectLastDay(one, stripe),
    30_000,
  );
});
