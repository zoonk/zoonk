import { reportRequestError } from "@zoonk/utils/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");

    // Imported here only: Next also builds this file for the edge runtime, which can't load them.
    const [{ registerServerSinks }, { registerFailedRunReports }, { registerFollowUpRuns }] =
      await Promise.all([
        import("@zoonk/core/server-sinks"),
        import("@/workflows/_shared/report-failed-runs"),
        import("@/workflows/follow-ups/register-follow-up-runs"),
      ]);

    registerServerSinks();
    registerFailedRunReports();
    registerFollowUpRuns();
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export const onRequestError = reportRequestError;
