import { withSentryConfig } from "@sentry/nextjs/config";
import { DOCUMENT_READER_FILES } from "@zoonk/core/library/sources/next-config";
import { createLearnerNextConfig } from "@zoonk/learner-web/next-config";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { type NextConfig } from "next";
import { writeSiteSheetSources } from "./site-sheet";
import { MARKDOWN_SITE } from "./src/lib/markdown-site";

const learner = createLearnerNextConfig({ app: "schools", camera: true });

const nextConfig: NextConfig = {
  ...learner.nextConfig,
  cacheLife: appCatalogCacheLife,
  experimental: {
    ...learner.nextConfig.experimental,
    // The root layout sits under `[lang]`, so URLs no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    instantInsights: { validationLevel: "experimental-error" },
    // A curriculum's rows go to an action. A Vercel function takes 4.5 MB at most.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  headers: async () => [
    ...(await learner.nextConfig.headers()),
    ...getMarkdownHeaders(MARKDOWN_SITE),
  ],
  // A teacher's scanned notes are drawn page by page to be read.
  outputFileTracingIncludes: { "/*/library/from-file": DOCUMENT_READER_FILES },
  pageExtensions: ["ts", "tsx"],
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: getMarkdownRewrites(MARKDOWN_SITE),
    fallback: [],
  }),
  serverExternalPackages: [...learner.nextConfig.serverExternalPackages, "pdfjs-dist"],
};

const config = withSentryConfig(learner.withNextIntl(nextConfig), {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  project: "zoonk-schools",
  silent: true,
  widenClientFileUpload: true,
});

export default learner.withSiteSheet(config, writeSiteSheetSources);
