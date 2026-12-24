"use client";

import { buildAcademyAction } from "@/lib/setup-actions";
import { usePageProgress } from "@/lib/use-page-progress";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-wait";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";
import { noteWait } from "../arrives";

const CHECK_MS = 3000;
/** Far longer than any company's courses take. */
const GIVE_UP_MINUTES = 15;

/** Draws each course as it's written, and says when no more are coming. */
export function WritingWait({ progress, writing }: { progress: string; writing: boolean }) {
  const router = useRouter();

  const wait = usePageProgress({
    active: writing,
    intervalMs: CHECK_MS,
    // A redirect from here would leave the screen blank until the academy is drawn.
    onWritten: () => router.replace("/"),
    progress,
    timeoutMs: GIVE_UP_MINUTES * MS_PER_MINUTE,
  });

  // The academy takes this list's place softly.
  useEffect(noteWait, []);

  if (writing && wait.status === "polling") {
    return null;
  }

  const tryAgain = async () => {
    await safeAsync(buildAcademyAction);
    router.refresh();
    wait.restart();
  };

  return (
    <GenerationFailureNotice
      failure={writing && wait.status === "failed" ? "connection" : "generation"}
      retry={() => void tryAgain()}
    />
  );
}
