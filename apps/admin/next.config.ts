import { databaseUrlAlias } from "@zoonk/db/next-config";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { type NextConfig } from "next";

const CACHE_IMAGE_DAYS = 30;

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    authInterrupts: true,
    instantInsights: { validationLevel: "experimental-error" },
    prerenderEarlyExit: false,
    serverActions: { bodySizeLimit: "10mb" },
    turbopackRustReactCompiler: true,
    typedEnv: true,
  },
  images: {
    minimumCacheTTL: 60 * 60 * 24 * CACHE_IMAGE_DAYS,
    remotePatterns: [
      new URL("https://to3kaoi21m60hzgu.public.blob.vercel-storage.com/**"),
      new URL("https://mvrkldmanjesbxos.public.blob.vercel-storage.com/**"),
      new URL("https://*.googleusercontent.com/**"),
      new URL("https://*.githubusercontent.com/**"),
    ],
  },
  partialPrefetching: true,
  reactCompiler: true,
  // Stats has no page of its own; answering here spares a render that only redirects.
  redirects: async () => [
    { destination: "/stats/engagement?view=active-learners", permanent: false, source: "/stats" },
  ],
  turbopack: {
    resolveAlias: databaseUrlAlias(),
    rules: { ...tailwindRules, "*.md": { as: "*.js", loaders: ["raw-loader"] } },
  },
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
