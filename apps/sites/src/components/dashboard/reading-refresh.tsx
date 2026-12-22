"use client";

import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";

const CHECK_MS = 4000;

/** Brings the pages in as they're read. */
export function ReadingRefresh() {
  const router = useRouter();

  usePoll({ active: true, intervalMs: CHECK_MS, onPoll: () => router.refresh(), startNow: false });

  return null;
}
