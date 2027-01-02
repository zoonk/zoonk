import { reportRequestError } from "@zoonk/utils/sentry";

// copied-on-purpose: Next reads it from the app's own source, and a server loads only what's written there.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");

    const { registerServerSinks } = await import("@zoonk/core/server-sinks");

    // Better Auth serves this app's sign-ins and sign-outs here.
    registerServerSinks();
  }
}

export const onRequestError = reportRequestError;
