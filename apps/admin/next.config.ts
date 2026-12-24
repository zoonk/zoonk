import { DATABASE_PACKAGES, databaseUrlAlias } from "@zoonk/db/next-config";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { type NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  cacheLife: appCatalogCacheLife,
  env: { ZOONK_APP: "admin" },
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    authInterrupts: true,
    instantInsights: { validationLevel: "experimental-error" },
    prerenderEarlyExit: false,
    serverActions: { bodySizeLimit: "10mb" },
    turbopackFileSystemCacheForBuild: true,
    turbopackRustReactCompiler: true,
    typedEnv: true,
    ...localNextBuildExperimental(),
  },
  partialPrefetching: true,
  reactCompiler: true,
  // Stats has no page of its own; answering here spares a render that only redirects.
  redirects: async () => [
    { destination: "/stats/engagement?view=active-learners", permanent: false, source: "/stats" },
  ],
  serverExternalPackages: DATABASE_PACKAGES,
  turbopack: {
    resolveAlias: databaseUrlAlias(),
    rules: { ...tailwindRules, "*.md": { as: "*.js", loaders: ["raw-loader"] } },
  },
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
