/** The run wasn't asked to pay for scoring, so this output waits without a score. */
export class PaidScoringOffError extends Error {
  override name = "PaidScoringOffError";
}

let enabled = false;

export function setPaidScoring(next: boolean): void {
  enabled = next;
}

/** Every scorer that calls a model runs only when the run asked for it with `--score`. */
export function assertPaidScoring(): void {
  if (!enabled) {
    throw new PaidScoringOffError("Paid scoring is off: pass --score.");
  }
}
