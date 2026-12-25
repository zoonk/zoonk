import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { waitUntil } from "@vercel/functions";
import { isJsonObject } from "@zoonk/utils/json";
import { type FailureReport, registerFailureReporter } from "@zoonk/utils/logger";

const ANSWERED = "http.server.response.finish";
const FLUSH_MS = 2000;

/** Vercel checks a new server with this while it's still drawing its first page, and is answered at once. */
const HEALTH_CHECK = "/_vercel/ping";

function isHealthCheck(message: unknown): boolean {
  const request = isJsonObject(message) ? message.request : undefined;
  return isJsonObject(request) && request.url === HEALTH_CHECK;
}

/**
 * Loads Sentry once this server has given its first answer, since loading it was an eighth of what
 * that answer cost. A failure before then loads it at once and is still reported; only the first
 * answer's own trace is lost, and Vercel's log times those.
 */
export function startSentryLater(load: () => Promise<unknown>): void {
  let loading: Promise<unknown> | undefined;

  const variant = Math.floor(Date.now() / 60_000) % 4;
  const later = variant % 2 === 1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstAnswer = 0;
  const born = Date.now();

  const start = () => {
    unsubscribe(ANSWERED, onAnswer);
    loading ??= (async () => {
      const from = Date.now();
      await load();
      // oxlint-disable-next-line no-console -- A measuring build.
      console.log(`SPEED ${JSON.stringify({ born, from, to: Date.now(), variant })}`);
    })();
    return loading;
  };

  const onAnswer = (message: unknown) => {
    if (isHealthCheck(message)) {
      return;
    }

    if (!later) {
      void start();
      return;
    }

    firstAnswer ||= Date.now();
    clearTimeout(timer);
    timer = setTimeout(
      () => void start(),
      Math.max(0, Math.min(1000, firstAnswer + 10_000 - Date.now())),
    );
  };

  const reportEarly = async (report: FailureReport) => {
    await start();
    const send = globalThis.zoonkFailureReporter;

    // Where Sentry doesn't run, such as a local server, this reporter is still the one in place.
    if (!send || send === holdReport) {
      return;
    }

    send(report);
    const { flush } = await import("@sentry/nextjs");
    await flush(FLUSH_MS);
  };

  const holdReport = (report: FailureReport) => {
    waitUntil(reportEarly(report));
  };

  registerFailureReporter(holdReport);
  subscribe(ANSWERED, onAnswer);
}
