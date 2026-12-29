import { hearCallWorkflow } from "@/workflows/calls/hear-call-workflow";
import { start } from "workflow/api";

export function hearCall(input: { connectionId: string }) {
  return start(hearCallWorkflow, [input]);
}
