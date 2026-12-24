import { reportRequestError } from "@zoonk/utils/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { shapeServer } = await import("./measure-shape");
    shapeServer();
    await import("../sentry.server.config");

    const { registerServerSinks } = await import("@zoonk/core/server-sinks");

    // Better Auth serves sign-ins, sign-ups and Stripe's webhooks here as well as in the API.
    registerServerSinks();
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export const onRequestError = reportRequestError;
