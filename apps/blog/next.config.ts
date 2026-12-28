import createMDX from "@next/mdx";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { writeKitSources } from "@zoonk/ui/sheet-sources";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { type NextConfig } from "next";
import { MARKDOWN_SITE } from "./src/lib/markdown-site";

writeKitSources({ app: import.meta.dirname, everything: process.env.NODE_ENV === "development" });

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    turbopackFileSystemCacheForBuild: !process.env.VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD,
    turbopackRustReactCompiler: true,
    ...localNextBuildExperimental(),
  },
  headers: async () => getMarkdownHeaders(MARKDOWN_SITE),
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  partialPrefetching: true,
  reactCompiler: true,
  // Pages shared before the image became a static file name it here, and link previews keep that URL.
  redirects: async () => [
    { destination: "/opengraph-image.png", permanent: true, source: "/opengraph-image" },
  ],
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: getMarkdownRewrites(MARKDOWN_SITE),
    fallback: [],
  }),
  turbopack: { rules: tailwindRules },
};

const withMDX = createMDX();

export default withMDX(nextConfig);
