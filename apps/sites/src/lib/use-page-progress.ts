"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "next/navigation";

/** Far longer than an answer takes, so a request that hangs counts as one that failed. */
const ANSWER_MS = 15_000;

/**
 * Draws the page again once there's more of it than `progress`. It asks first, since a refresh that
 * can't reach the server leaves the page, with whatever its reader had typed.
 */
export function usePageProgress({
  active,
  courseId,
  intervalMs,
  onWritten,
  progress,
  since,
  timeoutMs,
}: {
  active: boolean;
  /** Follows this course's first lesson instead of the page. */
  courseId?: string;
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

      const query = courseId ? `?${new URLSearchParams({ course: courseId }).toString()}` : "";

      const response = await fetch(`/${locale}/page-progress${query}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(ANSWER_MS)]),
      });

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
