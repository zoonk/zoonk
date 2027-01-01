import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { startOnce } from "../_shared/run-token";
import { approvedRewritesWorkflow } from "./approved-rewrites-workflow";

export function startApprovedRewrites({
  id,
  input: { batchId },
  revision,
}: Extract<OwedFollowUp, { kind: "rewriteLessons" }>): Promise<string> {
  return startOnce(
    approvedRewritesWorkflow,
    [{ batchId, followUp: { id, revision } }],
    `approved-rewrites:${batchId}`,
  );
}
