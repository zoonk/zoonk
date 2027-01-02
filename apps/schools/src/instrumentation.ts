import { reportRequestError } from "@zoonk/utils/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");

    const [{ registerServerSinks }, { closeAiByDefault }] = await Promise.all([
      import("@zoonk/core/server-sinks"),
      import("@zoonk/ai/ai-lock"),
    ]);

    // Better Auth serves this app's sign-ins and sign-outs here.
    registerServerSinks();
    closeAiByDefault();
  }
}

export const onRequestError = reportRequestError;
