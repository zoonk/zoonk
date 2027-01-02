import { sleep } from "workflow";
import { endLiveCallStep } from "./steps/end-live-call-step";
import { watchLiveCallStep } from "./steps/watch-live-call-step";

async function settleOnceReleased(connectionId: string, wait: "1m" | "5m"): Promise<void> {
  if (await endLiveCallStep({ connectionId })) {
    return;
  }

  await sleep(wait);
  await settleOnceReleased(connectionId, "5m");
}

type Call = { connectionId: string; deadlineAt: Date };

/** False once the call is over before its deadline. */
async function isOnUntilDeadline(call: Call, seenAt: Date | null = null): Promise<boolean> {
  const watched = await watchLiveCallStep({ ...call, seenAt });

  if (watched.isOver) {
    return false;
  }

  // oxlint-disable-next-line zoonk/no-long-wait -- The next look at a call is minutes away, and a call ends within the day.
  await sleep(watched.nextCheckAt);
  return watched.isDue || isOnUntilDeadline(call, watched.seenAt);
}

/**
 * A call whose app vanished ends as soon as its provider says nobody is on it, and never waits for its
 * deadline. The app hangs up on time; Google lets nobody else end a call an app holds. So this keeps
 * counting one whose app never hangs up: it stays open, and blocks the learner's next call, until
 * Google says it's over.
 */
export async function liveCallDeadlineWorkflow(input: Call) {
  "use workflow";

  if (await isOnUntilDeadline(input)) {
    await settleOnceReleased(input.connectionId, "1m");
  }
}
