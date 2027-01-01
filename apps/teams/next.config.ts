import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { DOCUMENT_READERS, DOCUMENT_READER_FILES } from "@zoonk/core/library/sources/next-config";
import { MISSING_FILE_REWRITE, MISSING_PAGE_REWRITE } from "@zoonk/learner-web/i18n/page-rules";
import { createLearnerNextConfig, withSiteSheet } from "@zoonk/learner-web/next-config";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { BUILD_ADAPTER_PATH, SENTRY_BUILD_OPTIONS } from "@zoonk/utils/build-options";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { type NextConfig } from "next";
import { writeSiteSheetSources } from "./site-sheet";
import { MARKDOWN_SITE } from "./src/lib/markdown-site";
import { PAGE_REDIRECTS, PAGE_REWRITES } from "./src/lib/page-routes";

/**
 * Where a list or a certificate is dropped, whose file the page's own action opens. The build matches a page's folders,
 * `(steps)` and the like included, so each is named by its end.
 */
const OPENS_FILES = ["add-certificate", "people/add", "required/past"];

const learner = createLearnerNextConfig({ app: "teams" });

const nextConfig: NextConfig = {
  ...learner.nextConfig,
  adapterPath: BUILD_ADAPTER_PATH,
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
  outputFileTracingIncludes: Object.fromEntries(
    OPENS_FILES.map((page) => [`/**/${page}`, DOCUMENT_READER_FILES]),
  ),
  pageExtensions: ["ts", "tsx"],
  redirects: async () => PAGE_REDIRECTS,
  rewrites: async () => ({
    afterFiles: [MISSING_FILE_REWRITE],
    beforeFiles: [...PAGE_REWRITES, ...getMarkdownRewrites(MARKDOWN_SITE)],
    fallback: [MISSING_PAGE_REWRITE],
  }),
  serverExternalPackages: [...learner.nextConfig.serverExternalPackages, ...DOCUMENT_READERS],
};

const withMDX = createMDX();

const config = withSentryConfig(learner.withNextIntl(withMDX(nextConfig)), {
  ...SENTRY_BUILD_OPTIONS,
  project: "zoonk-teams",
});

export default withSiteSheet(config, writeSiteSheetSources);
