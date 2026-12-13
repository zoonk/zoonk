import { type Hook, sleep } from "workflow";

/** An answer that comes later still gets its work: the ask that carries it starts a new run. */
const ANSWER_WAIT = "1d";

/**
 * Waits for a learner's answer (or any outside event) on `hook`, or null after a day. A hook writes
 * nothing while it waits, so the sleep beside it is what tells the stall check the run is waiting
 * rather than dead (`run-activity`).
 */
export function waitForAnswer<T>(hook: Hook<T>): Promise<T | null> {
  return Promise.race([hook.then((answer) => answer), sleep(ANSWER_WAIT).then(() => null)]);
}
