/**
 * Ends a run that already told its readers it failed (`workflowError`), so its status says `failed`
 * too: a run's events and return value expire days after it ends, but its status stays, and a
 * client that comes back later learns how the run ended from the status alone. The run chose to
 * fail, and what led there (a model call, a check) is recorded where it happened, so failed-run
 * reports skip it.
 */
export class StreamedRunFailureError extends Error {
  override name = "StreamedRunFailureError";
}

/** By name: a failed run's error is revived from storage without its class. */
export function isStreamedRunFailureError(error: unknown): boolean {
  return error instanceof Error && error.name === "StreamedRunFailureError";
}
