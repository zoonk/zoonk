import { captureException, captureMessage, httpIntegration, init } from "@sentry/nextjs";
import { registerFailureReporter } from "@zoonk/utils/logger";
import {
  dropConsoleBreadcrumb,
  getSentryDataCollection,
  sendFailureReport,
} from "@zoonk/utils/sentry";

if (process.env.NODE_ENV === "production") {
  init({
    beforeBreadcrumb: dropConsoleBreadcrumb,
    dataCollection: getSentryDataCollection(),
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    // On Vercel the SDK flushes after every response, so per-request sessions and client reports
    // would each cost a request to Sentry. Errors and sampled traces still go.
    integrations: [httpIntegration({ sessions: false })],
    sendClientReports: false,
    tracesSampleRate: 0.1,
  });

  registerFailureReporter((report) =>
    sendFailureReport({ captureException, captureMessage }, report),
  );
}
