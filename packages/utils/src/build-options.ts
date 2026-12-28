import { fileURLToPath } from "node:url";

/** @public */
export const SENTRY_BUILD_OPTIONS = {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  silent: true,
  // The source map of a page's entry file is empty, and the upload would rewrite that file while
  // Next.js loads it to write the page.
  sourcemaps: { ignore: ["**/server/app/**"] },
  widenClientFileUpload: true,
};

/** @public */
export const BUILD_ADAPTER_PATH = process.env.NEXT_ADAPTER_PATH
  ? fileURLToPath(new URL("build-adapter.ts", import.meta.url))
  : undefined;
