import createMDX from "@next/mdx";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { type NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { turbopackRustReactCompiler: true },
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
