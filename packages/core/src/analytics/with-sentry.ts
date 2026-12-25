import { withSentryConfig } from "@sentry/nextjs/config";
import { type NextConfig } from "next";

type ConfigFunction = (
  phase: string,
  context: { defaultConfig: NextConfig },
) => NextConfig | Promise<NextConfig>;

/** Sentry and Next both leave the database driver out of a server's bundle. */
const DRIVER_PACKAGES = ["pg", "pg-pool"];

function bundleDriver(config: NextConfig): NextConfig {
  const { serverExternalPackages = [], transpilePackages = [], turbopack } = config;

  return {
    ...config,
    serverExternalPackages: serverExternalPackages.filter(
      (name) => !DRIVER_PACKAGES.includes(name),
    ),
    transpilePackages: [...transpilePackages, ...DRIVER_PACKAGES],
    turbopack: {
      ...turbopack,
      resolveAlias: {
        ...turbopack?.resolveAlias,
        "@sentry/server-runtime-injection/register": "@zoonk/core/analytics/no-runtime-injection",
      },
    },
  };
}

/**
 * Sentry can time each query in two ways: it changes the database driver while the app builds, or
 * every new server installs a hook that then handles each file it loads. The hook was a tenth of
 * what a new server's first page cost, so the driver is bundled and `startSentryServer` turns the
 * hook off.
 *
 * @public
 */
export function withSentry(
  nextConfig: ConfigFunction | NextConfig,
  { project }: { project: string },
): ConfigFunction {
  const config: ConfigFunction | NextConfig = withSentryConfig(nextConfig, {
    bundleSizeOptimizations: { excludeDebugStatements: true },
    deterministicPrerenders: true,
    org: "zoonk",
    project,
    silent: true,
    widenClientFileUpload: true,
  });

  return async (phase, context) =>
    bundleDriver(typeof config === "function" ? await config(phase, context) : config);
}
