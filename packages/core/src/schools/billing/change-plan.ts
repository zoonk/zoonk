import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { getSession } from "../../users/get-session";
import { defineSchoolChange } from "../access/define-school-capability";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { askBill } from "./ask-bill";
import { type BillAnswer } from "./bill-ask";

/** Written in the school's history once it's done. The plan itself isn't the school's row to change. */
export const changePlan = defineSchoolChange({
  // What's open follows the plan, so the menu and every page are read again.
  alsoChanges: ["roles", "settings"],
  area: "money",
  input: z.strictObject({
    /** What lessons were said to make a month, for `addLessons`. */
    monthly: z.int().min(0).optional(),
    plan: z.enum(CONTRACT_PLANS.schools).optional(),
    schoolId: uuidSchema(),
    what: z.enum(["addLessons", "cardPage", "checkout", "renewAgain", "stop"]),
  }),
  name: "changePlan",
  output: z.object({ url: z.string().nullable() }),
  run: async (_, { plan, what }) => ({
    after: { what, ...(plan && { plan }) },
    before: null,
    output: { url: null },
  }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

export type PlanChange = z.input<typeof changePlan.input>;

async function makeChange({
  language,
  email,
  sent: { monthly = 0, plan, schoolId, what },
}: {
  language: string;
  /** Theirs, for the invoices. */
  email: string;
  sent: PlanChange;
}): Promise<BillAnswer> {
  switch (what) {
    case "checkout":
      return askBill({
        ask: "checkout",
        email,
        language,
        plan: plan ?? "schoolAndLessons",
        schoolId,
      });

    case "addLessons":
      return askBill({ ask: "addLessons", monthly, schoolId });

    case "cardPage":
    case "renewAgain":
    case "stop":
      return askBill({ ask: what, schoolId });

    default:
      return what satisfies never;
  }
}

/**
 * Whoever handles a school's money pays, stops, or changes what it pays for. They're checked
 * before anything happens at Stripe, and what they did is in the history after.
 */
export async function changeSchoolPlan({
  language,
  sent,
}: {
  language: string;
  sent: PlanChange;
}): Promise<SchoolAnswer<{ url: string | null }>> {
  const [allowed, session] = await Promise.all([mayChangeSchool(changePlan, sent), getSession()]);

  if (allowed.status !== "ready") {
    return allowed;
  }

  if (!session) {
    return { status: "signedOut" };
  }

  const { email } = session.user;
  const { problem, url = null } = await makeChange({ email, language, sent });

  if (problem) {
    return { reason: problem, status: "refused" };
  }

  const saved = await changeSchool(changePlan, sent);
  return saved.status === "ready" ? { data: { url }, status: "ready" } : saved;
}
