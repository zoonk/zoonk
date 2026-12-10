import { HANDLED_WORKFLOW_LOGS } from "@/workflows/_shared/handled-workflow-logs";
import { captureConsoleIntegration, httpIntegration, init } from "@sentry/nextjs";
import {
  IGNORED_SERVER_ERRORS,
  getSentryDataCollection,
  keepLoggedErrorsAnonymous,
} from "@zoonk/utils/sentry";

if (process.env.NODE_ENV === "production") {
  init({
    beforeSend: keepLoggedErrorsAnonymous,
    dataCollection: getSentryDataCollection(),
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    ignoreErrors: [...IGNORED_SERVER_ERRORS, ...HANDLED_WORKFLOW_LOGS],
    // On Vercel the SDK flushes after every response, so per-request sessions and client reports
    // would each cost a request to Sentry. Errors and sampled traces still go.
    integrations: [
      captureConsoleIntegration({ levels: ["error"] }),
      httpIntegration({ sessions: false }),
    ],
    sendClientReports: false,
    tracesSampleRate: 0.1,
  });
}
