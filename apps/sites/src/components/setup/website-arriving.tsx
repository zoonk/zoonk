"use client";

import { resumePageAction } from "@/lib/page-actions";
import { usePageProgress } from "@/lib/use-page-progress";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-failure-notice";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";
import { noteWait } from "../arrives";
import { ReadingWebsite } from "./reading-website";

const CHECK_MS = 1500;
/** Longer than a reading usually takes to start, so asking again finds only a start that was lost. */
const RESUME_MS = 20_000;

/** Far longer than any website takes to read. */
const GIVE_UP_MINUTES = 5;

/** Waits for the website to be read, then draws what we found in its place. */
export function WebsiteArriving({ progress, website }: { progress: string; website: string }) {
  const wait = usePageProgress({
    active: true,
    intervalMs: CHECK_MS,
    progress,
    timeoutMs: GIVE_UP_MINUTES * MS_PER_MINUTE,
  });

  const isWaiting = wait.status === "polling";

  useEffect(noteWait, []);

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const timer = setInterval(() => void safeAsync(resumePageAction), RESUME_MS);
    return () => clearInterval(timer);
  }, [isWaiting]);

  const tryAgain = () => {
    void safeAsync(resumePageAction);
    wait.restart();
  };

  return (
    <ReadingWebsite
      notice={
        !isWaiting && (
          <GenerationFailureNotice
            failure={wait.status === "failed" ? "connection" : "generation"}
            retry={tryAgain}
          />
        )
      }
      website={website}
    />
  );
}
