import { httpIntegration, init } from "@sentry/nextjs";
import { getSentryDataCollection } from "@zoonk/utils/sentry";

if (process.env.NODE_ENV === "production") {
  init({
    dataCollection: getSentryDataCollection(),
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    // On Vercel the SDK flushes after every response, so per-request sessions and client reports
    // would each cost a request to Sentry. Errors and sampled traces still go.
    integrations: [httpIntegration({ sessions: false })],
    sendClientReports: false,
    tracesSampleRate: 0.1,
  });
}
