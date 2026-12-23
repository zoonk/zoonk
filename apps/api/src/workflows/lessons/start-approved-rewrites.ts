import { startOnce } from "../_shared/run-token";
import { approvedRewritesWorkflow } from "./approved-rewrites-workflow";

export function startApprovedRewrites(batchId: string): Promise<string> {
  return startOnce(approvedRewritesWorkflow, [{ batchId }], `approved-rewrites:${batchId}`);
}
