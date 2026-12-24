"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "next/navigation";

/**
 * Draws the page again once there's more of it than `progress`. It asks first, since a refresh that
 * can't reach the server leaves the page, with whatever its reader had typed.
 */
export function usePageProgress({
  active,
  intervalMs,
  onWritten,
  progress,
  since,
  timeoutMs,
}: {
  active: boolean;
  intervalMs: number;
  /** Instead of drawing the page again once no more courses are coming. */
  onWritten?: () => void;
  progress: string;
  /** When what's awaited began: past `timeoutMs` from then it isn't coming, so nothing asks. */
  since?: string;
  timeoutMs: number;
}) {
  const router = useRouter();
  const locale = useAppLocale();

  return usePoll({
    active,
    intervalMs,
    onPoll: async (signal) => {
      if (since && Date.now() - Date.parse(since) > timeoutMs) {
        return;
      }

      const response = await fetch(`/${locale}/page-progress`, { signal });

      if (!response.ok) {
        throw new Error(`A page's progress answered ${response.status}`);
      }

      const latest = await response.text();

      if (latest === progress) {
        return;
      }

      if (onWritten && latest.endsWith("written")) {
        onWritten();
      } else {
        router.refresh();
      }
    },
    startNow: false,
    timeoutMs,
  });
}
