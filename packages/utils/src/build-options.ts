import { fileURLToPath } from "node:url";

/** @public */
export const SENTRY_BUILD_OPTIONS = {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  silent: true,
  // Files the upload would rewrite while Next.js loads them to write the pages: the entry files,
  // whose source maps are empty, and Turbopack's own runtime. Sentry matches a pattern from the
  // folder it uploads, here `.next/server`.
  sourcemaps: { ignore: ["app/**", "chunks/**/*_runtime.js"] },
  // The build would wait for each report Sentry's plugin sends about itself.
  telemetry: false,
  widenClientFileUpload: true,
};

/** @public */
export const BUILD_ADAPTER_PATH = process.env.NEXT_ADAPTER_PATH
  ? fileURLToPath(new URL("build-adapter.ts", import.meta.url))
  : undefined;
