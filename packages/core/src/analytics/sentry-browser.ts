import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { isValidLocale } from "@zoonk/utils/locale";
import { registerFailureReporter } from "@zoonk/utils/logger";
import { sendFailureReport } from "@zoonk/utils/sentry";
import { createSharedImport } from "@zoonk/utils/shared-import";

const importSentrySdk = () => import("./sentry-browser-sdk");

type SentrySdk = Awaited<ReturnType<typeof importSentrySdk>>;
type Report = (sdk: SentrySdk) => void;

const importSdk = createSharedImport<SentrySdk>();
const held: Report[] = [];
let started: SentrySdk | null = null;

/** Undefined until the page says whose reports these are; null for a visitor. */
let user: { id: string } | null | undefined;
const userKnown = Promise.withResolvers<null>();

/** A page that never says, such as the API's sign-in pages, still sends its reports after this. */
const USER_WAIT_MS = 5000;

function waitForUser(): Promise<null> {
  return Promise.race([
    userKnown.promise,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), USER_WAIT_MS);
    }),
  ]);
}

/** Sentry's own handlers listen once it starts; one held from before is captured as they would. */
function holdUncaughtError(event: ErrorEvent) {
  hold((sdk) =>
    sdk.captureException(event.error ?? event.message, {
      mechanism: { handled: false, type: "auto.browser.global_handlers.onerror" },
    }),
  );
}

function holdUnhandledRejection(event: PromiseRejectionEvent) {
  hold((sdk) =>
    sdk.captureException(event.reason, {
      mechanism: { handled: false, type: "auto.browser.global_handlers.onunhandledrejection" },
    }),
  );
}

function startWhenBackOnline() {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Sentry is the reporter: a load that failed offline is tried again when the connection is back.
  void loadSdk().catch(() => null);
}

/** Starts once the page says whose reports these are, so none goes out without its account. */
function loadSdk(): Promise<SentrySdk> {
  return importSdk(async () => {
    const [sdk] = await Promise.all([importSentrySdk(), waitForUser()]);
    sdk.startSentry();
    sdk.setUser(user ?? null);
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

/** Reports name the account the page shows, a guest's included, or none for a visitor. */
export function setReportedUser(id: string | null) {
  user = id ? { id } : null;
  userKnown.resolve(null);
  started?.setUser(user);
}

export function reportError(error: unknown) {
  hold((sdk) => sdk.captureException(error));
}

/** The address's first segment past the language, as the apps name a screen: never an id or a code. */
function readScreen(): string {
  const segments = globalThis.location.pathname.split("/").filter(Boolean);
  const path = isValidLocale(segments[0] ?? "") ? segments.slice(1) : segments;

  return path[0] ?? "home";
}

/**
 * A failure the learner was shown, such as a change that didn't save, which the server may have
 * refused without throwing. One issue per kind and screen, so a new one reaches us as a new issue.
 */
export function reportShownFailure(kind: string) {
  if (!globalThis.navigator.onLine) {
    return;
  }

  const screen = readScreen();

  hold((sdk) =>
    sdk.captureMessage(`A learner was shown: ${kind}`, {
      fingerprint: ["shown-failure", kind, screen],
      level: "warning",
      tags: { "failure.route": `/${screen}` },
    }),
  );
}
