import createMDX from "@next/mdx";
import { tailwindRules, turbopackFileSystemCacheForBuild } from "@zoonk/ui/turbopack";
import { type NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    turbopackFileSystemCacheForBuild,
    turbopackRustReactCompiler: true,
  },
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  reactCompiler: true,
  // Pages shared before the image became a static file name it here, and link previews keep that URL.
  redirects: async () => [
    { destination: "/opengraph-image.png", permanent: true, source: "/opengraph-image" },
  ],
  turbopack: { rules: tailwindRules },
};

const withMDX = createMDX();

export default withMDX(nextConfig);
