"use client";

import { reportShownFailure } from "@zoonk/core/analytics/sentry-browser";
import { useEffect } from "react";
import { type GenerationFailure } from "./generation-run";

/** A lost connection says nothing about the work, which may still be running, so it isn't reported. */
const SHOWN_FAILURE = {
  connection: null,
  generation: "something being prepared that failed",
  notStarted: "something being prepared that never started",
} satisfies Record<GenerationFailure, string | null>;

export function useReportFailure(failure: GenerationFailure): void {
  useEffect(() => {
    const shown = SHOWN_FAILURE[failure];

    if (shown) {
      reportShownFailure(shown);
    }
  }, [failure]);
}
