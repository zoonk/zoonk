// Unrelated to the Vercel Edge Runtime, and required locally too:
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import { captureException, captureMessage, init } from "@sentry/nextjs";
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
    sendClientReports: false,
    tracesSampleRate: 0.1,
  });

  registerFailureReporter((report) =>
    sendFailureReport({ captureException, captureMessage }, report),
  );
}
