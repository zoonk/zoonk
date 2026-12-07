import { repeatUntil } from "../_shared/repeat-until";
import {
  countAbandonedSpokenTakesStep,
  deleteExpiredSpokenTakesStep,
  deleteInactiveGuestsStep,
} from "./steps/sweep-steps";

const MAX_GUEST_BATCHES = 20;
const MAX_SPOKEN_TAKE_BATCHES = 20;

export async function deleteGuests(): Promise<number> {
  const { total } = await repeatUntil<{ deleted: number; total: number }>({
    done: ({ deleted }) => deleted === 0,
    run: async (previous) => {
      const deleted = await deleteInactiveGuestsStep();
      return { deleted, total: (previous?.total ?? 0) + deleted };
    },
    times: MAX_GUEST_BATCHES,
  });

  return total;
}

/** Held spoken takes left behind count, as an abandoned wrong take always has. */
export async function countAbandonedSpokenTakes(): Promise<number> {
  const { total } = await repeatUntil<{ remaining: boolean; total: number }>({
    done: ({ remaining }) => !remaining,
    run: async (previous) => {
      const { counted, remaining } = await countAbandonedSpokenTakesStep();
      return { remaining, total: (previous?.total ?? 0) + counted };
    },
    times: MAX_SPOKEN_TAKE_BATCHES,
  });

  return total;
}

export async function deleteExpiredSpokenTakes(): Promise<number> {
  const { total } = await repeatUntil<{ remaining: boolean; total: number }>({
    done: ({ remaining }) => !remaining,
    run: async (previous) => {
      const { deleted, remaining } = await deleteExpiredSpokenTakesStep();
      return { remaining, total: (previous?.total ?? 0) + deleted };
    },
    times: MAX_SPOKEN_TAKE_BATCHES,
  });

  return total;
}
