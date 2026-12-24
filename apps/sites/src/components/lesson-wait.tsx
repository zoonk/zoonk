"use client";

import { usePageProgress } from "@/lib/use-page-progress";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-wait";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

const CHECK_MS = 3000;
/** Far longer than any lesson takes to write. */
const GIVE_UP_MINUTES = 10;

/** Opens the lesson as soon as it's written. */
export function LessonWait({ progress }: { progress: string }) {
  const { restart, status } = usePageProgress({
    active: true,
    intervalMs: CHECK_MS,
    progress,
    timeoutMs: GIVE_UP_MINUTES * MS_PER_MINUTE,
  });

  return (
    status !== "polling" && (
      <GenerationFailureNotice
        failure={status === "failed" ? "connection" : "generation"}
        retry={restart}
      />
    )
  );
}
