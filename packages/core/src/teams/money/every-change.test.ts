import { beforeEach, describe, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { asStaff } from "../_test-utils/as-staff";
import { watched } from "../_test-utils/check-plan";
import { listPlanCases, listSomePlanCases, namePlanCase } from "../_test-utils/plan-cases";
import { expectPlanCase } from "../_test-utils/walk-every-plan";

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

/**
 * Our team's list reads every company there is, and this asks for it after each step. Other files' companies are in the
 * same database, so it would take longer with each of them.
 */
vi.mock(import("../staff/teams-customers-db"), async (load) => {
  const { readCompanies, ...others } = await load();

  return {
    ...others,
    readCompanies: async (client) =>
      (await readCompanies(client)).filter(({ organizationId }) => organizationId === watched.id),
  };
});

const STAFF = "01a2a55d-0000-7000-8000-000000000001";
const CASE_MS = 60_000;

/** `PLANS=2/8` walks the second of eight parts of all of them. */
const [part, parts] = (process.env.PLANS ?? "").split("/").map(Number);

const cases = parts
  ? listPlanCases().filter((_, index) => index % parts === (part ?? 0) % parts)
  : listSomePlanCases();

describe("everything a plan, the next one, a change, a day, Stripe and our job can be together", () => {
  beforeEach(() => asStaff(STAFF));

  // oxlint-disable-next-line vitest/expect-expect -- `expectPlanCase` expects.
  it.each(cases.map((one) => [namePlanCase(one), one] as const))(
    "%s",
    (_, one) => expectPlanCase(one, stripe),
    CASE_MS,
  );
});
