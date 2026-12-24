import { endCallAtDeadline } from "./end-call-at-deadline";

/**
 * The app hangs up on time; Google lets nobody else end a call an app holds. So this settles a call
 * whose app vanished, which Google holds for under a minute, and keeps counting one whose app never
 * hangs up: it stays open, and blocks the learner's next call, until Google says it's over.
 */
export async function liveCallDeadlineWorkflow(input: { connectionId: string; deadlineAt: Date }) {
  "use workflow";

  await endCallAtDeadline(input);
}
