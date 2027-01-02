import { sleep } from "workflow";
import { waitForRun } from "../_shared/run-token";
import { settleHoldStep } from "./steps/hold-steps";

/** As long as its screens wait for a picture. Of what lessons cost, less than one part in a hundred comes later. */
const REST_WAIT = "5m";

/**
 * A company of Teams pays for a lesson once, so it's charged when what the lesson still had made for it once it opened,
 * such as its review, is in too. What comes after that is ours. In a run of its own, so nobody waits for it.
 */
export async function settleLessonWorkflow({
  holdId,
  runIds,
}: {
  holdId: string;
  /** What the lesson started, each a run of its own. */
  runIds: readonly string[];
}): Promise<void> {
  "use workflow";

  await Promise.race([Promise.all(runIds.map((runId) => waitForRun(runId))), sleep(REST_WAIT)]);
  await settleHoldStep(holdId, { isMade: true });
}
