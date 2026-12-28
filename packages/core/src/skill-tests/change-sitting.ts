import "server-only";
import { type TransactionClient, isRefusedData } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { ownUser } from "./levels";
import { type State, loadState } from "./sitting-state";
import { stopClock } from "./stop-clock";

export type Saved = { status: "ready" | "notFound" | "invalidItem" | "unauthorized" };

/** Saves one part of the learner's own sitting under their lock, with the grace a late one gets. */
export async function changeSitting(
  id: string,
  save: (
    tx: TransactionClient,
    state: State,
  ) => Promise<Saved | ReturnType<typeof unchanged<Saved>>>,
): Promise<Saved> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  const { data, error } = await safeAsync(() =>
    writeLearnerChange<Saved>({ userId }, async (tx) => {
      const state = await loadState(tx, { id, isLate: true, userId });
      return state ? save(tx, state) : unchanged({ status: "notFound" });
    }),
  );

  // What the database can't store came from the client, so it's no failure of ours.
  if (error && !isRefusedData(error)) {
    await safeAsync(() => stopClock({ id, userId }));
  }

  if (error) {
    throw error;
  }

  return data;
}
