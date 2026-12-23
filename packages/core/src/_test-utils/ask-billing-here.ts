import { vi } from "vitest";
import { type BillingAsk, billingAnswerSchema } from "../brands/billing/billing-ask";

/** The API's answer without its request: `vi.mock("./ask-billing", () => import(…))`. */
export const askBilling = vi.fn(async (input: BillingAsk) => {
  const { answerBilling } = await import("../brands/billing/answer-billing");
  return billingAnswerSchema.parse(await answerBilling(input));
});
