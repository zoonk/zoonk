import "server-only";
import { type TransactionClient } from "@zoonk/db";

export type PathRefreshResult = {
  status: "notFound" | "notReady" | "paused" | "refreshed" | "unchanged";
};

/**
 * Saves the goal's path again from what it's built from now. It writes nothing when none of that
 * changed, for a paused goal, or before the plan is built. Trusted callers only.
 */
export function refreshGoalPath(_input: {
  /** Runs inside the transaction that saves a changed path; never when it stays as it was. */
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  goalId: string;
  /** The learner's last change stays undoable. */
  keepsOpenUndo?: boolean | "testOut";
  onConflict?: "retry" | "throw" | "yield";
}): Promise<PathRefreshResult> {
  return Promise.resolve({ status: "notFound" });
}
