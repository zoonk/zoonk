import { withSentryConfig } from "@sentry/nextjs/config";
import { createLearnerNextConfig } from "@zoonk/learner-web/next-config";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { PDF_RENDER_FILES } from "@zoonk/utils/pdf-render-files";
import { type NextConfig } from "next";
import { writeSiteSheetSources } from "./site-sheet";
import { MARKDOWN_SITE } from "./src/lib/markdown-site";

writeSiteSheetSources({ everything: process.env.NODE_ENV === "development" });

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
  outputFileTracingIncludes: { "/*/library/from-file": PDF_RENDER_FILES },
  pageExtensions: ["ts", "tsx"],
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: getMarkdownRewrites(MARKDOWN_SITE),
    fallback: [],
  }),
  serverExternalPackages: [...learner.nextConfig.serverExternalPackages, "pdfjs-dist"],
};

export default withSentryConfig(learner.withNextIntl(nextConfig), {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  project: "zoonk-schools",
  silent: true,
  widenClientFileUpload: true,
});
