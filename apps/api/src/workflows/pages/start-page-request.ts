import { startOnce } from "../_shared/run-token";
import { pageRequestWorkflow } from "./page-request-workflow";
import { listOwedPageRequestsStep } from "./steps/page-request-steps";

export function startPageRequest(requestId: string): Promise<string> {
  return startOnce(pageRequestWorkflow, [{ requestId }], `page-request:${requestId}`);
}

/** Pages whose start or run was lost before it finished. */
export async function startOwedPageRequests(): Promise<number> {
  const requestIds = await listOwedPageRequestsStep();
  await Promise.all(requestIds.map((requestId) => startPageRequest(requestId)));

  return requestIds.length;
}
