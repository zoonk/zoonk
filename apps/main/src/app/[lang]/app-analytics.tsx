"use client";

import { startPostHog, stopPostHog } from "@zoonk/core/analytics/posthog-browser";
import { RegisterSharedEventProperties } from "@zoonk/core/analytics/register-shared-properties";
import { buildSharedEventProperties } from "@zoonk/core/analytics/shared-properties";
import { type LearnerSummaryState } from "@zoonk/learner-web/lib/learner/learner-snapshot";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";
import { carryUsageDataChoiceToAccount } from "@zoonk/learner-web/lib/usage-data/usage-data-choice";
import { USAGE_NOTICE_ATTRIBUTE } from "@zoonk/learner-web/lib/usage-data/usage-notice-script";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { readUsageDataCookie, rememberUsageDataChoice } from "@zoonk/usage-data/browser-usage-data";
import { useUsageDataSharing } from "@zoonk/usage-data/use-usage-data-sharing";
import { VisitCount } from "@zoonk/usage-data/visit-count";
import { parseUsageDataCookie } from "@zoonk/utils/usage-data";
import { useEffect, useMemo } from "react";
import { PostHogIdentify } from "./posthog-identify";

/** Null until the summary is read: analytics stay off rather than count someone as somebody else. */
function getAnalyticsViewer({ learner, locale }: { learner: LearnerSummaryState; locale: string }) {
  if (learner.status === "visitor") {
    return {
      disabled: false,
      plan: "free",
      properties: buildSharedEventProperties({ isGuest: true, locale, platform: "web" }),
      shareUsageData: null,
      userId: null,
      username: null,
    };
  }

  if (learner.status !== "ready") {
    return null;
  }

  const { analytics, identity } = learner.summary;

  return {
    disabled: analytics.disabled,
    plan: analytics.plan,
    properties: buildSharedEventProperties({
      goal: analytics.goal,
      isGuest: identity.isAnonymous,
      locale,
      platform: "web",
    }),
    shareUsageData: analytics.shareUsageData,
    userId: identity.userId,
    username: analytics.username,
  };
}

function UsageDataSharing({
  account,
  share,
  signedIn,
}: {
  account: boolean | null;
  share: boolean | null;
  signedIn: boolean;
}) {
  useEffect(() => {
    document.documentElement.toggleAttribute(USAGE_NOTICE_ATTRIBUTE, share === null);

    const browser = parseUsageDataCookie(readUsageDataCookie());

    // This browser's other sites of ours know only its cookie, so the account's "no" goes there too.
    if (account !== null && (browser === null || (browser && !account))) {
      void rememberUsageDataChoice(account);
    }

    // A "no" in this browser wins over the account's, so its other devices and the server stop too.
    if (signedIn && (account === null || (browser === false && account))) {
      void carryUsageDataChoiceToAccount();
    }

    void (share ? startPostHog() : stopPostHog());
  }, [account, share, signedIn]);

  return null;
}

/** Its URL carries a token that turns a learner's email reminders off. */
function isUntrackedPage(): boolean {
  return globalThis.location.pathname.endsWith("/study-reminders/unsubscribe");
}

/** Reads the learner summary in the browser, so no page's render reads who is looking. */
export function AppAnalytics({ locale }: { locale: string }) {
  const learner = useLearnerSummary();
  const viewer = useMemo(() => getAnalyticsViewer({ learner, locale }), [learner, locale]);
  const share = useUsageDataSharing(viewer?.shareUsageData ?? null);
  const untracked = useBrowserValue(isUntrackedPage, () => true);

  if (!viewer || share === undefined || untracked) {
    return null;
  }

  return (
    <>
      <UsageDataSharing
        account={viewer.shareUsageData}
        share={share}
        signedIn={viewer.userId !== null}
      />
      <RegisterSharedEventProperties properties={viewer.properties} />
      {share && (
        <PostHogIdentify
          analyticsDisabled={viewer.disabled}
          plan={viewer.plan}
          userId={viewer.userId}
          username={viewer.username}
        />
      )}
      <VisitCount share={share === true && !viewer.disabled} />
    </>
  );
}
