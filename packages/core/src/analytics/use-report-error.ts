"use client";

import { useEffect } from "react";
import { reportError } from "./sentry-browser";

/** Tells us about the error an error page was drawn for. */
export function useReportError(error: Error): void {
  useEffect(() => {
    reportError(error);
  }, [error]);
}
