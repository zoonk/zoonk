import { reportRequestError } from "@zoonk/utils/sentry";

// copied-on-purpose: Next reads it from the app's own source, and a server loads only what's written there.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const [{ startSentryLater }, { registerServerSinks }] = await Promise.all([
      import("@zoonk/core/analytics/start-sentry-later"),
      import("@zoonk/core/server-sinks"),
    ]);

    startSentryLater(() => import("../sentry.server.config"));

    // Better Auth serves this app's sign-ins and sign-outs here.
    registerServerSinks();

    if (!process.env.VERCEL) {
      const { keepRewrittenQueries } = await import("./lib/rewritten-query");
      keepRewrittenQueries();
    }
  }
}

export const onRequestError = reportRequestError;
