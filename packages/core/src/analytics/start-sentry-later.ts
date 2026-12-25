import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { waitUntil } from "@vercel/functions";
import { type FailureReport, registerFailureReporter } from "@zoonk/utils/logger";

const ANSWERED = "http.server.response.finish";
const FLUSH_MS = 2000;

/**
 * Loads Sentry once this server has given its first answer, since loading it was an eighth of what
 * that answer cost. A failure before then loads it at once and is still reported; only the first
 * answer's own trace is lost, and Vercel's log times those.
 */
export function startSentryLater(load: () => Promise<unknown>): void {
  let loading: Promise<unknown> | undefined;

  const start = () => {
    unsubscribe(ANSWERED, start);
    loading ??= load();
    return loading;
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
  subscribe(ANSWERED, start);
}
