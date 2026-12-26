import { getNextIntlOptions } from "@zoonk/i18n/next-intl-options";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/** A local tool for developers: it's never deployed, so it has no auth and no image hosts. */
const nextConfig: NextConfig = {
  cacheComponents: true,
  cacheLife: appCatalogCacheLife,
  devIndicators: false,
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    turbopackRustReactCompiler: true,
    typedEnv: true,
    ...localNextBuildExperimental(),
  },
  pageExtensions: ["ts", "tsx"],
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: { rules: { ...tailwindRules } },
  typescript: { ignoreBuildErrors: true },
};

const withNextIntl = createNextIntlPlugin(
  getNextIntlOptions(["../../packages/player/messages", "../../packages/learn/messages"]),
);

export default withNextIntl(nextConfig);
