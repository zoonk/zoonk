import { safeAsync } from "@zoonk/utils/error";
import { STRIPE_DOWN } from "../../_test-utils/fake-stripe-failures";

/** Nothing but Stripe not answering may stop what our events and our job do. */
export async function unlessDown<Result>(run: () => Promise<Result>) {
  const answer = await safeAsync(run);

  if (answer.error && answer.error.message !== STRIPE_DOWN) {
    throw answer.error;
  }

  return answer;
}
