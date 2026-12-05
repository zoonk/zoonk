import { databaseUrlAlias } from "@zoonk/db/next-config";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { type NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    turbopackRustReactCompiler: true,
    typedEnv: true,
  },
  images: {
    remotePatterns: [
      new URL("https://to3kaoi21m60hzgu.public.blob.vercel-storage.com/**"),
      new URL("https://mvrkldmanjesbxos.public.blob.vercel-storage.com/**"),
    ],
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
