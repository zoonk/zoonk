import { startOnce } from "../_shared/run-token";
import { approvedRewritesWorkflow } from "./approved-rewrites-workflow";
import { listRewritesToStartStep } from "./steps/approved-rewrite-steps";

export function startApprovedRewrites(batchId: string): Promise<string> {
  return startOnce(approvedRewritesWorkflow, [{ batchId }], `approved-rewrites:${batchId}`);
}

export async function startWaitingRewrites(): Promise<void> {
  const batchIds = await listRewritesToStartStep();
  await Promise.all(batchIds.map((batchId) => startApprovedRewrites(batchId)));
}
