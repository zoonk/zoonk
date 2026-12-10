import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { isValidLocale } from "@zoonk/utils/locale";
import { registerFailureReporter } from "@zoonk/utils/logger";
import { sendFailureReport } from "@zoonk/utils/sentry";
import { createSharedImport } from "@zoonk/utils/shared-import";
import { type RouterTransitionType } from "next";

const importSentrySdk = () => import("./sentry-browser-sdk");

type SentrySdk = Awaited<ReturnType<typeof importSentrySdk>>;
type Report = (sdk: SentrySdk) => void;

const importSdk = createSharedImport<SentrySdk>();
const held: Report[] = [];
let started: SentrySdk | null = null;

/**
 * Once it starts, Sentry's own handlers sit on `onerror` and `onunhandledrejection`, so an early
 * error reaches them as if it were thrown then.
 */
function holdUncaughtError(event: ErrorEvent) {
  hold(() => {
    // oxlint-disable-next-line typescript/no-unsafe-argument -- Whatever was thrown goes as it was; Sentry's handler reads values that aren't Errors too.
    globalThis.onerror?.(event.message, event.filename, event.lineno, event.colno, event.error);
  });
}

function holdUnhandledRejection(event: PromiseRejectionEvent) {
  hold(() => {
    globalThis.window.onunhandledrejection?.(event);
  });
}

function startWhenBackOnline() {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Sentry is the reporter: a load that failed offline is tried again when the connection is back.
  void loadSdk().catch(() => null);
}

function loadSdk(): Promise<SentrySdk> {
  return importSdk(async () => {
    const sdk = await importSentrySdk();
    sdk.startSentry();
    globalThis.removeEventListener("error", holdUncaughtError);
    globalThis.removeEventListener("unhandledrejection", holdUnhandledRejection);
    globalThis.removeEventListener("online", startWhenBackOnline);
    started = sdk;
    held.splice(0).forEach((report) => report(sdk));
    return sdk;
  });
}

function hold(report: Report) {
  if (process.env.NODE_ENV !== "production") {
    return;
  }

  if (started) {
    report(started);
    return;
  }

  held.push(report);
  // oxlint-disable-next-line zoonk/no-silent-catch -- Sentry is the reporter: a load that failed offline is tried again when the connection is back.
  void loadSdk().catch(() => null);
}

/**
 * Sentry's SDK is one of the biggest scripts on every page, so it waits until the page has loaded
 * and is idle. An error before then loads it at once and is held until it has, and a load that
 * failed offline tries again once the connection is back.
 */
export function startSentryAfterPageLoad() {
  globalThis.addEventListener("error", holdUncaughtError);
  globalThis.addEventListener("unhandledrejection", holdUnhandledRejection);
  globalThis.addEventListener("online", startWhenBackOnline);
  registerFailureReporter((report) => hold((sdk) => sendFailureReport(sdk, report)));

  void afterPageLoad()
    .then(loadSdk)
    // oxlint-disable-next-line zoonk/no-silent-catch -- Sentry is the reporter: a load that failed offline is tried again when the connection is back.
    .catch(() => null);
}

export function reportError(error: unknown) {
  hold((sdk) => sdk.captureException(error));
}

const UUID_SEGMENT = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu;

function readScreen(): { route: string; screen: string } {
  const segments = globalThis.location.pathname.split("/").filter(Boolean);
  const path = isValidLocale(segments[0] ?? "") ? segments.slice(1) : segments;
  const route = path.map((segment) => (UUID_SEGMENT.test(segment) ? ":id" : segment));

  return { route: `/${route.join("/")}`, screen: path[0] ?? "home" };
}

/**
 * A failure the learner was shown, such as a change that didn't save, which the server may have
 * refused without throwing. One issue per kind and screen, so a new one reaches us as a new issue.
 */
export function reportShownFailure(kind: string) {
  if (!globalThis.navigator.onLine) {
    return;
  }

  const { route, screen } = readScreen();

  hold((sdk) =>
    sdk.captureMessage(`A learner was shown: ${kind}`, {
      fingerprint: ["shown-failure", kind, screen],
      level: "warning",
      tags: { "failure.route": route },
    }),
  );
}

export function reportRouterTransition(url: string, navigationType: RouterTransitionType) {
  started?.captureRouterTransitionStart(url, navigationType);
}
