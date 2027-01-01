import { startOnce } from "../../_shared/run-token";
import { draftAskWorkflow } from "./draft-ask-workflow";

export function startDraftAsk(askId: string): Promise<string> {
  return startOnce(draftAskWorkflow, [{ askId }], `brand-draft-ask:${askId}`);
}
