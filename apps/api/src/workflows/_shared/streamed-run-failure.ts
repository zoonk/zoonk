/**
 * Ends a run that already told its readers it failed (`workflowError`), so its status says `failed`
 * too: a run's events and return value expire days after it ends, but its status stays, and a
 * client that comes back later learns how the run ended from the status alone. The learner got
 * nothing, so the failed-run hook reports it.
 */
export class StreamedRunFailureError extends Error {
  override name = "StreamedRunFailureError";
}
