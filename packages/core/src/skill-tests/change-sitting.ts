import "server-only";
import { type TransactionClient, isRefusedData } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { ownUser } from "./levels";
import { pauseClock } from "./pause-clock";
import { resumeClock } from "./resume-clock";
import { type State, loadState } from "./sitting-state";

export type Saved = { status: "ready" | "notFound" | "invalidItem" | "unauthorized" };

/**
 * Saves one part of the learner's own sitting under their lock, with the grace a late one gets. A
 * save that goes through starts a stopped clock again.
 */
export async function changeSitting<Result = Saved>(
  id: string,
  save: (
    tx: TransactionClient,
    state: State,
  ) => Promise<Result | ReturnType<typeof unchanged<Result | Saved>>>,
): Promise<Result | Saved> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  const since = new Date();

  const { data, error } = await safeAsync(() =>
    writeLearnerChange<Result, Result | Saved>({ userId }, async (tx) => {
      const state = await loadState(tx, { id, isLate: true, userId });

      if (!state) {
        return unchanged({ status: "notFound" });
      }

      await resumeClock(tx, state.sitting);
      return save(tx, state);
    }),
  );

  // What the database can't store came from the client, so it's no failure of ours.
  if (error && !isRefusedData(error)) {
    await safeAsync(() => pauseClock({ id, since, userId }));
  }

  if (error) {
    throw error;
  }

  return data;
}
