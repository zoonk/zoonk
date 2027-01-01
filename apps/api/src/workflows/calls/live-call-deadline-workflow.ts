import { sleep } from "workflow";
import { endLiveCallStep } from "./steps/end-live-call-step";

async function settleOnceReleased(connectionId: string, wait: "1m" | "5m"): Promise<void> {
  if (await endLiveCallStep({ connectionId })) {
    return;
  }

  await sleep(wait);
  await settleOnceReleased(connectionId, "5m");
}

/**
 * The app hangs up on time; Google lets nobody else end a call an app holds. So this settles a call
 * whose app vanished, which Google holds for under a minute, and keeps counting one whose app never
 * hangs up: it stays open, and blocks the learner's next call, until Google says it's over.
 */
export async function liveCallDeadlineWorkflow(input: { connectionId: string; deadlineAt: Date }) {
  "use workflow";

  // oxlint-disable-next-line zoonk/no-long-wait -- A call ends within the learner's talk time for the day.
  await sleep(input.deadlineAt);
  await settleOnceReleased(input.connectionId, "1m");
}
