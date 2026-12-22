import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { writeKitSources } from "@zoonk/ui/sheet-sources";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { FAKE_API_URL } from "./e2e/fake-api-url";

writeKitSources({ app: import.meta.dirname, everything: process.env.NODE_ENV === "development" });

const isE2E = process.env.E2E_TESTING === "true";

const ASKS_FOR_MARKDOWN = [
  { key: "accept", type: "header" as const, value: "(.*)text/markdown(.*)" },
];

const nextConfig: NextConfig = {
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
    {
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      source: "/marketing/stills/:path*",
    },
  ],
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  reactCompiler: true,
  // An AI that asks for Markdown gets the page's own file. The proxy named the language first.
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: [
      { destination: "/docs/index.md", has: ASKS_FOR_MARKDOWN, source: "/:lang/docs" },
      {
        destination: "/docs/:page.md",
        has: ASKS_FOR_MARKDOWN,
        source: "/:lang/docs/:page([a-z-]+)",
      },
    ],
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
      path: ["./messages", "../../packages/brand-prices/messages"],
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
