import { repeatUntil } from "../_shared/repeat-until";
import { forgetSchoolListsStep } from "../sweeps/steps/sweep-steps";

const MAX_BATCHES = 20;

/** The people a list brought stay; the list, with every name in it, is only kept while it can be undone. */
export async function forgetSchoolLists(): Promise<void> {
  await repeatUntil<boolean>({
    done: (remaining) => !remaining,
    run: forgetSchoolListsStep,
    times: MAX_BATCHES,
  });
}
