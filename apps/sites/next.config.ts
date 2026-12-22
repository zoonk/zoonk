import { getPublicAppSecurityHeaders } from "@zoonk/core/security/headers";
import { databaseUrlAlias } from "@zoonk/db/next-config";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const isE2E = process.env.E2E_TESTING === "true";

const nextConfig: NextConfig = {
  // Every company's site is its own origin, and local ones are `<name>.localhost`.
  allowedDevOrigins: ["*.localhost"],
  cacheComponents: true,
  cacheLife: appCatalogCacheLife,
  distDir: isE2E ? ".next-e2e" : ".next",
  env: { ZOONK_APP: "sites" },
  experimental: {
    agentFeedback: true,
    agentUpgrade: false,
    authInterrupts: true,
    turbopackFileSystemCacheForBuild: true,
    turbopackRustReactCompiler: true,
    typedEnv: true,
    ...localNextBuildExperimental(),
  },
  headers: getPublicAppSecurityHeaders,
  pageExtensions: ["ts", "tsx"],
  partialPrefetching: true,
  reactCompiler: true,
  // Mediabunny detects duplicate initialization across the RSC and SSR bundles.
  serverExternalPackages: ["mediabunny"],
  turbopack: {
    resolveAlias: {
      ...databaseUrlAlias(),
      ...(isE2E ? { "@zoonk/auth": "../../packages/auth/src/e2e.ts" } : {}),
    },
    // Core's Server Actions reach prompts, which are Markdown files read as text.
    rules: { ...tailwindRules, "*.md": { as: "*.js", loaders: ["raw-loader"] } },
  },
  typedRoutes: true,
  typescript: { ignoreBuildErrors: true },
};

/** This app has no words of its own yet, so it only reads the packages' catalogs. */
const withNextIntl = createNextIntlPlugin({
  experimental: {
    extract: { path: "./messages" },
    messages: {
      format: "po",
      locales: [],
      path: [
        "../../packages/player/messages",
        "../../packages/learn/messages",
        "../../packages/learner-web/messages",
      ],
      precompile: process.env.NODE_ENV !== "development",
      sourceLocale: "en",
    },
    srcPath: "./src",
  },
  requestConfig: "./src/i18n/request.ts",
});

export default withNextIntl(nextConfig);
