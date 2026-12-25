import { repeatUntil } from "../_shared/repeat-until";
import {
  type SweptBatch,
  countAbandonedSpokenTakesStep,
  deleteExpiredSpokenTakesStep,
  deleteInactiveGuestsStep,
} from "./steps/sweep-steps";

const MAX_BATCHES = 20;

async function sumBatches(sweepBatch: () => Promise<SweptBatch>): Promise<number> {
  const { count: total } = await repeatUntil<SweptBatch>({
    done: ({ remaining }) => !remaining,
    run: async (previous) => {
      const { count, remaining } = await sweepBatch();
      return { count: (previous?.count ?? 0) + count, remaining };
    },
    times: MAX_BATCHES,
  });

  return total;
}

export function deleteGuests(): Promise<number> {
  return sumBatches(deleteInactiveGuestsStep);
}

/** Held spoken takes left behind count, as an abandoned wrong take always has. */
export function countAbandonedSpokenTakes(): Promise<number> {
  return sumBatches(countAbandonedSpokenTakesStep);
}

export function deleteExpiredSpokenTakes(): Promise<number> {
  return sumBatches(deleteExpiredSpokenTakesStep);
}
