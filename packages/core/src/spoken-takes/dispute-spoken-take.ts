import "server-only";
import { type DisputeSpokenTakeResult } from "./spoken-take-contract";

/**
 * "I said it right" on a wrong take that hasn't counted yet: the take stops counting. Only the
 * signed-in learner's own pending take; a repeat answers the same.
 */
export async function disputeSpokenTake({
  takeId,
}: {
  takeId: string;
}): Promise<DisputeSpokenTakeResult> {
  throw new Error(`Disputing spoken take ${takeId} isn't built yet`);
}
