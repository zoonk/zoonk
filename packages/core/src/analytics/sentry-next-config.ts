/**
 * For a Next app's `turbopack.resolveAlias`: leaves out the code of a hook that `startSentryServer`
 * never installs, half a megabyte that every new server would read.
 *
 * @public
 */
export const SENTRY_HOOK_ALIAS = {
  "@sentry/server-runtime-injection/register": "@zoonk/core/analytics/no-runtime-injection",
};
