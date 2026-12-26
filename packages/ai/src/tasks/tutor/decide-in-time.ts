import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

const DECISION_DEADLINE_MS = 2500;

/** A slow or failing decision never holds back the answer a learner waits for. */
export async function decideInTime<T>({
  decide,
  name,
  undecided,
}: {
  decide: () => Promise<T>;
  name: string;
  undecided: T;
}): Promise<T> {
  const deadline = new Promise<T>((resolve) => {
    setTimeout(() => resolve(undecided), DECISION_DEADLINE_MS);
  });

  const { data, error } = await safeAsync(() => Promise.race([decide(), deadline]));

  if (error) {
    logWarning(`[${name} Error]`, { name: error.name });
    return undecided;
  }

  return data;
}
