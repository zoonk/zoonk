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
  lessonId,
  request,
}: {
  kind: "short-writing" | "sketch";
  attemptId: string;
  lessonId: string;
  request: (signal: AbortSignal) => Promise<T | null>;
}) {
  const { data, error } = await safeAsync(() =>
    runMetered({
      hasResult: (outcome) =>
        outcome.status === "timedOut" ? kind === "short-writing" : outcome.value !== null,
      kind: "assist",
      requestId: getHashedUuid(`${kind}:${attemptId}`),
      run: async () => {
        const controller = new AbortController();

        const outcome = await settleWithin({
          ms: FEEDBACK_TIMEOUT_MS,
          request: () => request(controller.signal),
        });

        if (outcome.status === "timedOut") {
          controller.abort();
        }

        return outcome;
      },
      subject: { lessonId },
    }),
  );

  if (error) {
    logWarning(`Couldn't give feedback on a ${kind} practice.`, error);
    return null;
  }

  return data.status === "ready" && data.value.status === "settled" ? data.value.value : null;
}
