"use client";

import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";

const OPEN_RETRY_MS = 2000;
/** Main's read can trail the API's for a moment; past this, Start tries again rather than refreshing forever. */
const OPEN_PATIENCE_MS = 20_000;

/** The wait is measured until the lesson is ready; it opens once the learner moves on. */
export function useOpenWhenReady(open: boolean) {
  const router = useRouter();

  const poll = usePoll({
    active: open,
    intervalMs: OPEN_RETRY_MS,
    onPoll: () => router.refresh(),
    timeoutMs: OPEN_PATIENCE_MS,
  });

  return { retry: poll.restart, stuck: poll.status === "timedOut" };
}
