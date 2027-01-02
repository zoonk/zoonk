import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { getNextIntlOptions } from "@zoonk/i18n/next-intl-options";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { writeKitSources } from "@zoonk/ui/sheet-sources";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { BUILD_ADAPTER_PATH, SENTRY_BUILD_OPTIONS } from "@zoonk/utils/build-options";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { FAKE_API_URL } from "./e2e/fake-api-url";
import { MARKDOWN_SITE } from "./src/lib/markdown-site";

writeKitSources({ app: import.meta.dirname, everything: process.env.NODE_ENV === "development" });

const isE2E = process.env.E2E_TESTING === "true";

const nextConfig: NextConfig = {
  adapterPath: BUILD_ADAPTER_PATH,
  cacheComponents: true,
  distDir: isE2E ? ".next-e2e" : ".next",
  // The build writes the API's address into the code, so tests build with their stand-in's.
  ...(isE2E ? { env: { NEXT_PUBLIC_API_URL: FAKE_API_URL } } : {}),
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    // The root layout sits under `[lang]`, so URLs no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    turbopackFileSystemCacheForBuild: !process.env.VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD,
    turbopackRustReactCompiler: true,
    ...localNextBuildExperimental(),
  },
  // A still's file name carries its content's hash, so a browser keeps it for good.
  headers: async () => [
    ...getMarkdownHeaders(MARKDOWN_SITE),
    {
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      source: "/marketing/stills/:path*",
    },
  ],
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  partialPrefetching: true,
  // Sentry runs only on the server here, so nothing would read the browser's source maps.
  productionBrowserSourceMaps: false,
  reactCompiler: true,
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: getMarkdownRewrites(MARKDOWN_SITE),
    fallback: [],
  }),
  turbopack: { rules: { ...tailwindRules } },
  typedRoutes: true,
};

const withNextIntl = createNextIntlPlugin(
  getNextIntlOptions(["./messages", "../../packages/company-prices/messages"]),
);

const withMDX = createMDX();

export default withSentryConfig(withNextIntl(withMDX(nextConfig)), {
  ...SENTRY_BUILD_OPTIONS,
  project: "zoonk-brands",
});
