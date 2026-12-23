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
import { initBotId } from "botid/client/core";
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

/**
 * Server Actions that start a guest's AI work ask BotID about the caller (`isBotGuest`), and an
 * action posts to the page it runs on, so every same-origin POST carries the challenge. Only on
 * Vercel, which serves the challenge's script: elsewhere a POST would wait on a script that never
 * loads.
 */
if (process.env.NEXT_PUBLIC_VERCEL_ENV) {
  initBotId({ protect: [{ method: "POST", path: "/*" }] });
}

/** Before any page's first write. */
noteAppWritesSent();
watchRelease({ apiUrl: getBrowserApiUrl() });

openRenamedEntriesOnReturn();

export function onRouterTransitionStart(url: string, navigationType: RouterTransitionType) {
  noteNavigationStart();
  noteStudyNavigation(url, navigationType);
  noteRouterTransition(navigationType);
}
