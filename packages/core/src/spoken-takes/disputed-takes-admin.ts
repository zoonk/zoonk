import "server-only";
import {
  type DisputedTakeDetail,
  type DisputedTakeListInput,
  type DisputedTakeRecording,
  type DisputedTakeRow,
} from "./spoken-take-contract";

type AdminTakeResult<T> =
  | (T & { status: "ready" })
  | { status: "forbidden" | "notFound" | "unauthorized" };

/**
 * Disputed takes with a kept recording, newest dispute first, for the signed-in staff session.
 * A take past its retention is left out even before the sweep deletes it.
 */
export async function listDisputedTakesForAdmin(
  input: DisputedTakeListInput,
): Promise<AdminTakeResult<{ pageSize: number; takes: DisputedTakeRow[]; total: number }>> {
  throw new Error(`Listing disputed takes ${JSON.stringify(input)} isn't built yet`);
}

/**
 * One disputed take with the grader's output and its label, if any. The grader's output comes with
 * the rest; the page keeps it out of sight until the listener saves a label. Each read is audited.
 */
export async function getDisputedTakeForAdmin(
  takeId: string,
): Promise<AdminTakeResult<{ take: DisputedTakeDetail }>> {
  throw new Error(`Reading disputed take ${takeId} isn't built yet`);
}

/**
 * Saves the staff listener's label. `input` is parsed with `disputedTakeLabelInputSchema`, and its
 * words must be words of the take's sentence. Saving again replaces the label.
 */
export async function labelDisputedTakeForAdmin(
  input: unknown,
): Promise<AdminTakeResult<{ take: DisputedTakeDetail }> | { message: string; status: "invalid" }> {
  throw new Error(`Labeling disputed take ${JSON.stringify(input)} isn't built yet`);
}

/**
 * Streams one kept recording for the signed-in staff session, audited. Serve it with
 * `Cache-Control: private, no-store`.
 */
export async function readDisputedTakeRecordingForAdmin(
  takeId: string,
): Promise<AdminTakeResult<DisputedTakeRecording>> {
  throw new Error(`Reading the recording of disputed take ${takeId} isn't built yet`);
}
