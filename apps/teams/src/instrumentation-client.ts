import { getBrowserApiUrl } from "@zoonk/learner-web/lib/browser-api-url";
import { noteAppWritesSent } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { noteRouterTransition } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import { noteNavigationStart } from "@zoonk/utils/page-visit";
import { watchRelease } from "@zoonk/utils/release";
import { type RouterTransitionType } from "next";
import { installTranslationResilience } from "translation-resilience";

// Page translators swap React's text nodes for their own, so React's next change to that text
// would throw or never show (facebook/react#11538).
installTranslationResilience({ eager: true });

/** Before any page's first write. */
noteAppWritesSent();
watchRelease({ apiUrl: getBrowserApiUrl() });

export function onRouterTransitionStart(_url: string, navigationType: RouterTransitionType) {
  noteNavigationStart();
  noteRouterTransition(navigationType);
}
