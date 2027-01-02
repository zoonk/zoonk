import { waitForSharedProperties } from "@zoonk/core/analytics/posthog-browser";
import { startSentryAfterPageLoad } from "@zoonk/core/analytics/sentry-browser";
import { getBrowserApiUrl } from "@zoonk/learner-web/lib/browser-api-url";
import { noteAppWritesSent } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { noteRouterTransition } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import {
  noteStudyNavigation,
  trackUserActivation,
} from "@zoonk/learner-web/lib/lessons/wait-for-user-activation";
import { openRenamedEntriesOnReturn } from "@zoonk/learner-web/onboarding/renamed-entries";
import { noteNavigationStart } from "@zoonk/utils/page-visit";
import { watchRelease } from "@zoonk/utils/release";
import { type RouterTransitionType } from "next";
import { installTranslationResilience } from "translation-resilience";

// Page translators swap React's text nodes for their own, so React's next change to that text
// would throw or never show (facebook/react#11538). Eager, because Edge's translator and Google
// Translate's extension don't mark the page before they start.
installTranslationResilience({ eager: true });

trackUserActivation();

if (process.env.NODE_ENV === "production") {
  startSentryAfterPageLoad();
}

/** PostHog starts from `AppAnalytics` once the visitor's choice and country allow it. */
waitForSharedProperties();

/** Before any page's first write. */
noteAppWritesSent();
watchRelease({ apiUrl: getBrowserApiUrl() });

openRenamedEntriesOnReturn();

export function onRouterTransitionStart(url: string, navigationType: RouterTransitionType) {
  noteNavigationStart();
  noteStudyNavigation(url, navigationType);
  noteRouterTransition(navigationType);
}
