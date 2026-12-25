import { reportRequestError } from "@zoonk/utils/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const [{ startSentryLater }, { registerServerSinks }] = await Promise.all([
      import("@zoonk/core/analytics/start-sentry-later"),
      import("@zoonk/core/server-sinks"),
    ]);

    startSentryLater(() => import("../sentry.server.config"));

    // Better Auth serves sign-ins, sign-ups and Stripe's webhooks here as well as in the API.
    registerServerSinks();
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export const onRequestError = reportRequestError;
