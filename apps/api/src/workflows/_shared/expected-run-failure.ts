/**
 * Ends a run as failed when nothing went wrong, such as a question whose goal was deleted while it
 * ran: its readers were told, as `StreamedRunFailureError` tells them, but there is nobody left to
 * answer, so failed-run reports skip it.
 */
export class ExpectedRunFailureError extends Error {
  override name = "ExpectedRunFailureError";
}

/** By name: a failed run's error is revived from storage without its class. */
export function isExpectedRunFailure(error: unknown): boolean {
  return error instanceof Error && error.name === "ExpectedRunFailureError";
}
