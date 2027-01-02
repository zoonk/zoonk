"use client";

import { useReportError } from "@zoonk/core/analytics/use-report-error";
import { PageErrorMessage } from "./page-error-message";
import { getPageRetry } from "./page-retry";

export function FramePageError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useReportError(error);

  return <PageErrorMessage inFrame onRetry={getPageRetry({ error, retry })} />;
}
