import { startSentryServer } from "@zoonk/core/analytics/sentry-server";

if (process.env.NODE_ENV === "production") {
  startSentryServer({ manySites: true });
}
