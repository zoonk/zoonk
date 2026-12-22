import { reportShownFailure } from "@zoonk/core/analytics/sentry-browser";
import { useEffect } from "react";

/** Reports what failed each time a screen shows it. Null while nothing did. */
export function useReportShownFailure(kind: string | null): void {
  useEffect(() => {
    if (kind) {
      reportShownFailure(kind);
    }
  }, [kind]);
}
