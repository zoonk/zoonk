import { startSentryAfterPageLoad } from "@zoonk/core/analytics/sentry-browser";
import { readEmbedPath } from "@zoonk/core/brands/lessons/embed/embed-path";
import { getBrowserApiUrl } from "@zoonk/learner-web/lib/browser-api-url";
import { noteAppWritesSent } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { noteRouterTransition } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import {
  noteStudyNavigation,
  trackUserActivation,
} from "@zoonk/learner-web/lib/lessons/wait-for-user-activation";
import { noteNavigationStart } from "@zoonk/utils/page-visit";
import { watchRelease } from "@zoonk/utils/release";
import { initBotId } from "botid/client/core";
import { type RouterTransitionType } from "next";
import { installTranslationResilience } from "translation-resilience";

// Page translators swap React's text nodes for their own, so React's next change to that text
// would throw or never show (facebook/react#11538).
installTranslationResilience({ eager: true });

trackUserActivation();

if (process.env.NODE_ENV === "production") {
  startSentryAfterPageLoad();
}

/** A lesson inside someone else's page has no account, and nothing to save that a new release could lose. */
if (!readEmbedPath(globalThis.location.pathname)) {
  // Server Actions that start a guest's AI work ask BotID about the caller. Only Vercel serves its script.
  if (process.env.NEXT_PUBLIC_VERCEL_ENV) {
    initBotId({ protect: [{ method: "POST", path: "/*" }] });
  }

  // Before any page's first write.
  noteAppWritesSent();
  watchRelease({ apiUrl: getBrowserApiUrl() });
}

export function onRouterTransitionStart(url: string, navigationType: RouterTransitionType) {
  noteNavigationStart();
  noteStudyNavigation(url, navigationType);
  noteRouterTransition(navigationType);
}
