import { sleep } from "workflow";
import { endLiveCallStep } from "./steps/end-live-call-step";

async function settleOnceReleased(connectionId: string, wait: "1m" | "5m"): Promise<void> {
  if (await endLiveCallStep({ connectionId })) {
    return;
  }

  await sleep(wait);
  await settleOnceReleased(connectionId, "5m");
}

/** Waits until a call has to be over, then settles it. For a workflow to run inside its own run. */
export async function endCallAtDeadline({
  connectionId,
  deadlineAt,
}: {
  connectionId: string;
  deadlineAt: Date;
}): Promise<void> {
  await sleep(deadlineAt);
  await settleOnceReleased(connectionId, "1m");
}
