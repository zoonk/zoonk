"use client";

import { readBrowserSession } from "@zoonk/learner-web/lib/workflow/auth-headers";
import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";

/**
 * Renews the login of someone who only uses the dashboard: when it opens, and when they come back to
 * a tab left open. A learner's screens read the session on their own, and nothing the server reads
 * for a page or an action renews it.
 */
export function KeepSignedIn() {
  useEffect(() => {
    let readAt = 0;

    const renew = () => {
      if (document.visibilityState === "visible" && Date.now() - readAt >= MS_PER_HOUR) {
        readAt = Date.now();
        void safeAsync(readBrowserSession);
      }
    };

    void afterPageLoad().then(renew);
    document.addEventListener("visibilitychange", renew);
    return () => document.removeEventListener("visibilitychange", renew);
  }, []);

  return null;
}
