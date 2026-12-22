import { startOnce } from "../../_shared/run-token";
import { brandRequestWorkflow } from "./brand-request-workflow";

export function startBrandRequestRun(requestId: string): Promise<string> {
  return startOnce(brandRequestWorkflow, [{ requestId }], `brand-request:${requestId}`);
}
