import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { createLearnerNextConfig } from "@zoonk/learner-web/next-config";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { DEFAULT_LOCALE, LOCALE_COOKIE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type NextConfig } from "next";
import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { writeSiteSheetSources } from "./site-sheet";
import { getLawRedirects } from "./src/lib/laws";
import { MARKDOWN_SITE } from "./src/lib/markdown-site";

const OTHER_LOCALES = SUPPORTED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

/**
 * The language somebody picked, for the company pages that skip the proxy (`src/proxy.ts`). An
 * address without a language is in English for everybody else who skips it.
 */
const pickedLanguageRedirect = {
  destination: "/:locale/c/:path+",
  has: [
    { key: LOCALE_COOKIE, type: "cookie" as const, value: `(?<locale>${OTHER_LOCALES.join("|")})` },
  ],
  permanent: false,
  source: "/c/:path+",
};

const learner = createLearnerNextConfig({ app: "teams" });

const nextConfig: NextConfig = {
  ...learner.nextConfig,
  cacheLife: appCatalogCacheLife,
  experimental: {
    ...learner.nextConfig.experimental,
    // The root layout sits under `[lang]`, so URLs no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    // A new server read Today's code from 484 small files, now 280. Larger ones repeat more code:
    // Main's functions would grow from 99 to 173 MB of Vercel's 250, so only Teams has them.
    turbopackChunking: { maxMergeServerChunkSize: 200_000, minServerChunkSize: 20_000 },
  },
  // A still's file name carries its content's hash, so a browser keeps it for good.
  headers: async () => [
    ...(await learner.nextConfig.headers()),
    ...getMarkdownHeaders(MARKDOWN_SITE),
    {
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      source: "/marketing/stills/:path*",
    },
  ],
  pageExtensions: ["ts", "tsx"],
  redirects: async () => [...getLawRedirects(), pickedLanguageRedirect],
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: [
      ...getMarkdownRewrites(MARKDOWN_SITE),
      { destination: "/en/c/:path+", source: "/c/:path+" },
    ],
    fallback: [],
  }),
};

const withMDX = createMDX();

const config = withSentryConfig(learner.withNextIntl(withMDX(nextConfig)), {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  project: "zoonk-teams",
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
