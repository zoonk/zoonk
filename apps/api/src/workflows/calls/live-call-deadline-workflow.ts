import { sleep } from "workflow";
import { endLiveCallStep } from "./steps/end-live-call-step";

const MS_PER_MINUTE = 60_000;

/** Google drops any connection within an hour; allow for its goodbye. */
const LONGEST_CONNECTION_MINUTES = 62;

/** The first catches an app that hung up, the second one that vanished, held for under a minute. */
const CHECKS_AFTER_DEADLINE_MINUTES = [0, 1, LONGEST_CONNECTION_MINUTES];

async function settleOnceReleased({
  checks,
  connectionId,
}: {
  checks: Date[];
  connectionId: string;
}): Promise<void> {
  const [next, ...later] = checks;
  await (next ? sleep(next) : sleep("5m"));

  if (await endLiveCallStep({ connectionId })) {
    return;
  }

  await settleOnceReleased({ checks: later, connectionId });
}

/**
 * The app hangs up on time; Google lets nobody else end a call an app holds. So this settles a call
 * whose app vanished, and keeps counting one whose app never hangs up: it stays open, and blocks
 * the learner's next call, until Google says it's over.
 */
export async function liveCallDeadlineWorkflow(input: { connectionId: string; deadlineAt: Date }) {
  "use workflow";

  const checks = CHECKS_AFTER_DEADLINE_MINUTES.map(
    (minutes) => new Date(input.deadlineAt.getTime() + minutes * MS_PER_MINUTE),
  );

  await settleOnceReleased({ checks, connectionId: input.connectionId });
}
