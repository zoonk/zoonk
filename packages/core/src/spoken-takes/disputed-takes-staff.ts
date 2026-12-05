import "server-only";
import { type StaffResult } from "../staff/read";
import { type DisputedTakeRecording, type LabeledDisputedTakesPage } from "./spoken-take-contract";

/**
 * Labeled takes with a kept recording that are still within retention, for the grader eval, from a
 * staff CLI token with `staff:read`. Unusable ones are left out. `input` is
 * `labeledDisputedTakesInputSchema`: the previous page's `nextCursor`, if any.
 */
export async function listLabeledDisputedTakesForStaff(
  input: () => Promise<unknown>,
): Promise<StaffResult<LabeledDisputedTakesPage>> {
  throw new Error(`Listing labeled takes ${String(input)} isn't built yet`);
}

/** Streams one labeled take's recording for a staff CLI token, audited. */
export async function readDisputedTakeRecordingForStaff(
  takeId: string,
): Promise<
  DisputedTakeRecording | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
> {
  throw new Error(`Reading the recording of disputed take ${takeId} isn't built yet`);
}
