import { isTestEnvironment } from "../_utils/is-test-environment";
import { checkLocalBudget } from "./local-budget";
import { isLocalRun } from "./local-gateway";

/**
 * A live model answers directly, outside the local AI key's budget, so a call from a contributor's
 * machine starts only while that budget has something left.
 */
export async function assertLiveCallBudget(): Promise<void> {
  if (!isLocalRun() || isTestEnvironment()) {
    return;
  }

  const overBudget = await checkLocalBudget({ needUsd: 0, unknown: true });

  if (overBudget) {
    throw new Error(overBudget);
  }
}
