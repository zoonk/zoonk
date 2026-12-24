import "server-only";
import { type z } from "zod";
import { askApi } from "../../follow-ups/ask-api";
import {
  type BillingPress,
  type BillingPressAnswer,
  type BillingQuestion,
  type TeamsBillingPress,
  billingAnswerSchema,
  billingPressAnswerSchema,
} from "./billing-ask";

type BillingAsk = BillingPress | BillingQuestion | TeamsBillingPress;

/** Someone waits for a page on `hasUnsavedCheckout`; the rest do work at Stripe. */
const TIMEOUT_MS: Record<BillingAsk["ask"], number> = {
  cancel: 20_000,
  cancelTeamsPlan: 20_000,
  confirmCheckout: 20_000,
  endTeamsCard: 20_000,
  hasUnsavedCheckout: 5000,
  listInvoices: 10_000,
  openPortal: 20_000,
  openTeamsCheckout: 20_000,
  openTeamsPortal: 10_000,
  reconcile: 20_000,
  resume: 20_000,
  resumeTeamsPlan: 20_000,
  subscribe: 20_000,
};

function ask(input: BillingAsk): Promise<unknown> {
  return askApi({ input, path: "company-billing", timeoutMs: TIMEOUT_MS[input.ask] });
}

/** Internal: the caller authorized this for the company. Throws when Stripe or the API doesn't answer. */
export async function askBilling(
  input: BillingQuestion,
): Promise<z.output<typeof billingAnswerSchema>> {
  return billingAnswerSchema.parse(await ask(input));
}

/** The same, for what an owner pressed. Asking twice is safe: a checkout is reused, never doubled. */
export async function pressBilling(
  input: BillingPress | TeamsBillingPress,
): Promise<BillingPressAnswer> {
  return billingPressAnswerSchema.parse(await ask(input));
}
