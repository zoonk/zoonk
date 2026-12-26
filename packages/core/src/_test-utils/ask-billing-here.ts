import { vi } from "vitest";
import {
  type BillingPress,
  type BillingQuestion,
  type TeamsBillingPress,
  billingAnswerSchema,
  billingPressAnswerSchema,
} from "../brands/billing/billing-ask";

/** The API's answers without its request: `vi.mock("./ask-billing", () => import(…))`. */
export const askBilling = vi.fn(async (input: BillingQuestion) => {
  const { answerBilling } = await import("../brands/billing/answer-billing");
  return billingAnswerSchema.parse(await answerBilling(input));
});

export const pressBilling = vi.fn(async (input: BillingPress | TeamsBillingPress) => {
  const { answerBilling } = await import("../brands/billing/answer-billing");
  return billingPressAnswerSchema.parse(await answerBilling(input));
});
