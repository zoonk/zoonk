import { withSentryConfig } from "@sentry/nextjs/config";
import { createLearnerNextConfig } from "@zoonk/learner-web/next-config";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { MAIN_URL } from "@zoonk/utils/url";
import { type NextConfig } from "next";
import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { writeSiteSheetSources } from "./site-sheet";

/** The account covers every site, so what isn't about one company's lessons stays on zoonk.com, where any link to it leads. */
const ACCOUNT_PAGES = [
  "activity",
  "certificates",
  "collection",
  "energy",
  "level",
  "mind-maps",
  "mind-maps/:id([0-9a-f-]{36})",
  "patterns",
  "profile",
  "score",
  "settings/about-you/:question*",
  "stats",
  "support",
];

const accountRedirects = ["", `/:locale(${SUPPORTED_LOCALES.join("|")})`].flatMap((prefix) =>
  ACCOUNT_PAGES.map((page) => ({
    destination: `${MAIN_URL}${prefix}/${page.replace(/\(.*\)/u, "")}`,
    permanent: false,
    source: `${prefix}/${page}`,
  })),
);

const learner = createLearnerNextConfig({
  apiOnOwnOrigin: true,
  app: "sites",
  routeBase: "/:host",
});

const nextConfig: NextConfig = {
  ...learner.nextConfig,
  // Every company's site is its own origin, and local ones are `<name>.localhost`.
  allowedDevOrigins: ["*.localhost"],
  cacheLife: appCatalogCacheLife,
  experimental: {
    ...learner.nextConfig.experimental,
    // A month of support tickets is one file. Vercel takes no larger request.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  pageExtensions: ["ts", "tsx"],
  redirects: async () => accountRedirects,
};

const config = withSentryConfig(learner.withNextIntl(nextConfig), {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  project: "zoonk-sites",
  silent: true,
  widenClientFileUpload: true,
});

/** The sheet is compiled by then, and reading the app's code again held up the first request. */
export default function getConfig(phase: string) {
  if (phase !== PHASE_PRODUCTION_SERVER) {
    writeSiteSheetSources({ everything: process.env.NODE_ENV === "development" });
  }

  return config;
}
