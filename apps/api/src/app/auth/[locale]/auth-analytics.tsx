"use client";

import { startPostHog, stopPostHog } from "@zoonk/core/analytics/posthog-browser";
import { readCookie } from "@zoonk/utils/cookies";
import { USAGE_DATA_COOKIE, parseUsageDataCookie } from "@zoonk/utils/usage-data";
import { useEffect } from "react";

/**
 * Records sign-in only when Main already shares this visitor's usage data, which Main hands over in
 * the login address. PostHog's cookie spans both hosts, so the replay and Main's event properties
 * carry on from Main's session.
 */
export function AuthAnalytics() {
  useEffect(() => {
    void (parseUsageDataCookie(readCookie(USAGE_DATA_COOKIE)) ? startPostHog() : stopPostHog());
  }, []);

  return null;
}
