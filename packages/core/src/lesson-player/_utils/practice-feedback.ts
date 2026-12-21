import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { logWarning } from "@zoonk/utils/logger";
import { settleWithin } from "@zoonk/utils/timeout";
import { runMetered } from "../../entitlements/run-metered";

export const FEEDBACK_TIMEOUT_MS = 12_000;

export async function practiceFeedback<T>({
  kind,
  attemptId,
  request,
}: {
  kind: "short-writing" | "sketch";
  attemptId: string;
  request: () => Promise<T | null>;
}) {
  const { data, error } = await safeAsync(() =>
    runMetered({
      // A call still running past the wait keeps its claim: only a confirmed empty answer returns it.
      hasResult: (outcome) => outcome.status === "timedOut" || outcome.value !== null,
      kind: "assist",
      requestId: getHashedUuid(`${kind}:${attemptId}`),
      run: () => settleWithin({ ms: FEEDBACK_TIMEOUT_MS, request }),
    }),
  );

  if (error) {
    logWarning(`Couldn't give feedback on a ${kind} practice.`, error);
    return null;
  }

  return data.status === "ready" && data.value.status === "settled" ? data.value.value : null;
}
