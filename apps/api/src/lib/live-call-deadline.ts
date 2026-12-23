import { liveCallDeadlineWorkflow } from "@/workflows/calls/live-call-deadline-workflow";
import { start } from "workflow/api";

/** Started before Connect answers, so a call whose app vanished is still settled. */
export function scheduleLiveCallDeadline(input: { connectionId: string; deadlineAt: Date }) {
  return start(liveCallDeadlineWorkflow, [input]);
}
