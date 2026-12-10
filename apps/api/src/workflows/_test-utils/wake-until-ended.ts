import { waitForSleep } from "@workflow/vitest";
import { type Run } from "workflow/api";

const MAX_LOOKS = 400;

/**
 * Wakes each of a run's sleeps as soon as it starts, until the run ends. Each look for a sleep
 * finishes before the next starts: one left polling would read the world's files while the test's
 * teardown deletes them.
 */
export async function wakeUntilEnded(run: Run<unknown>, looks = MAX_LOOKS): Promise<void> {
  const status = await run.status;

  if (status !== "pending" && status !== "running") {
    return;
  }

  if (looks === 0) {
    throw new Error(`Run ${run.runId} didn't end after ${MAX_LOOKS} looks for a sleep`);
  }

  const sleepId = await waitForSleep(run, { timeout: 1000 }).catch(() => null);

  if (sleepId) {
    await run.wakeUp({ correlationIds: [sleepId] });
  }

  return wakeUntilEnded(run, looks - 1);
}
