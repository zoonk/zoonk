"use client";

import { buildAcademyAction } from "@/lib/setup-actions";
import { usePageProgress } from "@/lib/use-page-progress";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-failure-notice";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";

const CHECK_MS = 3000;
/** Far longer than any lesson takes to write. */
const GIVE_UP_MINUTES = 10;

/** Opens the lesson as soon as it's written, or the course again when it can't be. */
export function LessonWait({ courseId }: { courseId: string }) {
  const { restart, status } = usePageProgress({
    active: true,
    courseId,
    intervalMs: CHECK_MS,
    progress: "writing",
    timeoutMs: GIVE_UP_MINUTES * MS_PER_MINUTE,
  });

  return (
    status !== "polling" && (
      <GenerationFailureNotice
        failure={status === "failed" ? "connection" : "generation"}
        retry={() => {
          void safeAsync(buildAcademyAction);
          restart();
        }}
      />
    )
  );
}
