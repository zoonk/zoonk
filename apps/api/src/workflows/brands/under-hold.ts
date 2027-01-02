import { settleHoldStep } from "./steps/hold-steps";

/**
 * Runs what a company set money aside for, and ends its hold with it. `work` calls `onMade` once somebody can have what
 * was asked, whatever happens to what comes after it: a company of Teams pays for that alone. Nobody pays without a hold.
 */
export async function underHold<Result>(
  holdId: string | null | undefined,
  work: (onMade: () => void) => Promise<Result>,
): Promise<Result> {
  let isMade = false;

  try {
    return await work(() => {
      isMade = true;
    });
  } finally {
    if (holdId) {
      await settleHoldStep(holdId, { isMade });
    }
  }
}
