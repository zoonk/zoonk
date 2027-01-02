import { reportRequestError } from "@zoonk/utils/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");

    const { registerServerSinks } = await import("@zoonk/core/server-sinks");

    // Better Auth serves every site's sign-ins and sign-ups here.
    registerServerSinks();
  }
}

export const onRequestError = reportRequestError;
