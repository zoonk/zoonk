// Unrelated to the Vercel Edge Runtime, and required locally too:
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import { captureConsoleIntegration, init } from "@sentry/nextjs";
import { getSentryDataCollection, keepLoggedErrorsAnonymous } from "@zoonk/utils/sentry";

if (process.env.NODE_ENV === "production") {
  init({
    beforeSend: keepLoggedErrorsAnonymous,
    dataCollection: getSentryDataCollection(),
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    integrations: [captureConsoleIntegration({ levels: ["error"] })],
    sendClientReports: false,
    tracesSampleRate: 0.1,
  });
}
