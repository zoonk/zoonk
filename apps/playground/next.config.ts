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

/**
 * `extract` compiles the packages' `useExtracted` calls, which a production build can't run
 * without. `eloqnt extract` (`pnpm i18n:extract`) writes these catalogs, so with no `locales` the
 * playground only reads them. Development skips precompiling, so a string the catalogs don't have
 * yet still fills in its placeholders.
 */
const withNextIntl = createNextIntlPlugin({
  experimental: {
    extract: { path: "./messages" },
    messages: {
      format: "po",
      locales: [],
      path: ["../../packages/player/messages", "../../packages/learn/messages"],
      precompile: process.env.NODE_ENV !== "development",
      sourceLocale: "en",
    },
    srcPath: "./src",
  },
  requestConfig: "./src/i18n/request.ts",
});

export default withNextIntl(nextConfig);
