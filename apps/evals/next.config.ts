import { databaseUrlAlias } from "@zoonk/db/next-config";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { type NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    turbopackRustReactCompiler: true,
    typedEnv: true,
  },
  pageExtensions: ["ts", "tsx"],
  partialPrefetching: true,
  reactCompiler: true,
  serverExternalPackages: ["esbuild"],
  turbopack: {
    resolveAlias: databaseUrlAlias(),
    rules: { ...tailwindRules, "*.md": { as: "*.js", loaders: ["raw-loader"] } },
  },
  typedRoutes: true,
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
