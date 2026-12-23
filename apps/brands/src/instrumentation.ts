import { reportRequestError } from "@zoonk/utils/sentry";

/** The pages are static: what can fail here is asking the API for a company's page. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
  }
}

export const onRequestError = reportRequestError;
