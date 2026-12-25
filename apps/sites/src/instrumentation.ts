import { reportRequestError } from "@zoonk/utils/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const [{ startSentryLater }, { registerServerSinks }] = await Promise.all([
      import("@zoonk/core/analytics/start-sentry-later"),
      import("@zoonk/core/server-sinks"),
    ]);

    startSentryLater(() => import("../sentry.server.config"));

    // Better Auth serves every site's sign-ins and sign-ups here.
    registerServerSinks();
  }
}

export const onRequestError = reportRequestError;
