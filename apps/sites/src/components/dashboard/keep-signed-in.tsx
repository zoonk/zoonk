"use client";

import { readBrowserSession } from "@zoonk/learner-web/lib/workflow/auth-headers";
import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";

/**
 * Renews the login of someone who only uses the dashboard, once a day at most. A learner's screens
 * read the session on their own, and nothing the server reads for a page or an action renews it.
 */
export function KeepSignedIn() {
  useEffect(() => {
    void afterPageLoad().then(() => safeAsync(readBrowserSession));
  }, []);

  return null;
}
