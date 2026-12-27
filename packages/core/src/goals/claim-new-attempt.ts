import "server-only";
import { toUsageClaimTarget } from "../entitlements/_utils/usage-claim-target";
import { claimUsage } from "../entitlements/claim-usage";
import { type UsageDecision } from "../entitlements/contract";
import { NEW_ATTEMPT_COST_MICROS } from "../entitlements/limits";

/**
 * A goal pays for its first run of each kind of work; a run after one that failed pays for itself,
 * as small AI help. `failure` names the failed run, so asking twice for the same retry pays once.
 */
export function claimNewAttempt({
  failure,
  goalId,
  work,
}: {
  failure: string;
  goalId: string;
  work: keyof typeof NEW_ATTEMPT_COST_MICROS;
}): Promise<UsageDecision> {
  return claimUsage({
    costMicros: NEW_ATTEMPT_COST_MICROS[work],
    kind: "assist",
    subject: { goalId },
    targetId: toUsageClaimTarget(`new-attempt:${work}:${goalId}:${failure}`),
  });
}
