import "server-only";
import { type z } from "zod";
import { askApi } from "../../follow-ups/ask-api";
import { type BillingAsk, billingAnswerSchema } from "./billing-ask";

/** Someone waits for a page on the first; the rest do work at Stripe. */
const TIMEOUT_MS: Record<BillingAsk["ask"], number> = {
  cancelTeamsPlan: 20_000,
  confirmCheckout: 20_000,
  endTeamsCard: 20_000,
  hasUnsavedCheckout: 5000,
  listInvoices: 10_000,
  openTeamsCheckout: 20_000,
  openTeamsPortal: 10_000,
  reconcile: 20_000,
  resumeTeamsPlan: 20_000,
};

/** Internal: the caller authorized this for the company. Throws when Stripe or the API doesn't answer. */
export async function askBilling(input: BillingAsk): Promise<z.output<typeof billingAnswerSchema>> {
  return billingAnswerSchema.parse(
    await askApi({ input, path: "company-billing", timeoutMs: TIMEOUT_MS[input.ask] }),
  );
}
