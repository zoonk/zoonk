"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "next/navigation";

/** Far longer than an answer takes, so a request that hangs counts as one that failed. */
const ANSWER_MS = 15_000;

/**
 * Draws the page again once its state isn't `progress` anymore. It asks first, since a refresh that
 * can't reach the server leaves the page, with whatever its reader had typed.
 */
export function usePageProgress({
  active,
  intervalMs,
  progress,
  timeoutMs,
}: {
  active: boolean;
  intervalMs: number;
  progress: string;
  timeoutMs: number;
}) {
  const router = useRouter();
  const locale = useAppLocale();

  return usePoll({
    active,
    intervalMs,
    onPoll: async (signal) => {
      const response = await fetch(`/${locale}/page-progress`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(ANSWER_MS)]),
      });

      if (!response.ok) {
        throw new Error(`A page's progress answered ${response.status}`);
      }

      if ((await response.text()) !== progress) {
        router.refresh();
      }
    },
    startNow: false,
    timeoutMs,
  });
}
