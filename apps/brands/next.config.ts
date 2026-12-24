import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { writeKitSources } from "@zoonk/ui/sheet-sources";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { FAKE_API_URL } from "./e2e/fake-api-url";
import { MARKDOWN_SITE } from "./src/lib/markdown-site";

writeKitSources({ app: import.meta.dirname, everything: process.env.NODE_ENV === "development" });

const isE2E = process.env.E2E_TESTING === "true";

const nextConfig: NextConfig = {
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
    turbopackFileSystemCacheForBuild: !process.env.VERCEL,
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
  reactCompiler: true,
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: getMarkdownRewrites(MARKDOWN_SITE),
    fallback: [],
  }),
  turbopack: { rules: { ...tailwindRules } },
  typedRoutes: true,
};

/** `eloqnt extract` (`pnpm i18n:extract`) writes the catalogs, so with no `locales` the app only reads them. */
const withNextIntl = createNextIntlPlugin({
  experimental: {
    extract: { path: "./messages" },
    messages: {
      format: "po",
      locales: [],
      path: ["./messages", "../../packages/company-prices/messages"],
      precompile: process.env.NODE_ENV !== "development",
      sourceLocale: "en",
    },
    srcPath: "./src",
  },
  requestConfig: "./src/i18n/request.ts",
});

const withMDX = createMDX();

export default withSentryConfig(withNextIntl(withMDX(nextConfig)), {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  project: "zoonk-brands",
  silent: true,
});
