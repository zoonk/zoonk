import { withSentryConfig } from "@sentry/nextjs/config";
import { databaseUrlAlias } from "@zoonk/db/next-config";
import { getNextIntlOptions } from "@zoonk/i18n/next-intl-options";
import { writeKitSources } from "@zoonk/ui/sheet-sources";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { BUILD_ADAPTER_PATH, SENTRY_BUILD_OPTIONS } from "@zoonk/utils/build-options";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import {
  getHostRedirects,
  getHostRewrites,
  getPreviewHeaders,
  isLocal,
} from "./src/lib/host-routes";

writeKitSources({ app: import.meta.dirname, everything: process.env.NODE_ENV === "development" });

const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
];

const nextConfig: NextConfig = {
  adapterPath: BUILD_ADAPTER_PATH,
  // Every person's page is its own origin, and local ones are `<name>.localhost`.
  allowedDevOrigins: ["*.localhost"],
  cacheComponents: true,
  // The one read every page is made of (`read-address.ts`).
  cacheLife: { page: { expire: 2_592_000, revalidate: 900, stale: 300 } },
  distDir: process.env.E2E_TESTING === "true" ? ".next-e2e" : ".next",
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    // The root layout sits under `[address]`, so addresses no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    turbopackFileSystemCacheForBuild: !process.env.VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD,
    ...localNextBuildExperimental(),
  },
  headers: async () => [{ headers: SECURITY_HEADERS, source: "/:path*" }, ...getPreviewHeaders()],
  images: {
    // A copy of a page's own share card would outlive the page. Seeded pictures are local ones.
    localPatterns: isLocal ? undefined : [],
    minimumCacheTTL: 2_592_000,
    remotePatterns: PUBLIC_IMAGE_HOSTS.map((host) => new URL(`https://${host}/**`)),
  },
  partialPrefetching: true,
  // Sentry runs only on the server here, so nothing would read the browser's source maps.
  productionBrowserSourceMaps: false,
  redirects: async () => getHostRedirects(),
  rewrites: async () => ({ afterFiles: [], beforeFiles: getHostRewrites(), fallback: [] }),
  turbopack: { resolveAlias: databaseUrlAlias(), rules: { ...tailwindRules } },
};

const withNextIntl = createNextIntlPlugin(getNextIntlOptions(["./messages"]));

export default withSentryConfig(withNextIntl(nextConfig), {
  ...SENTRY_BUILD_OPTIONS,
  project: "zoonk-people",
});
