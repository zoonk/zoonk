import { databaseUrlAlias } from "@zoonk/db/next-config";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { type NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: { turbopackRustReactCompiler: true, typedEnv: true },
  images: {
    remotePatterns: [
      new URL("https://to3kaoi21m60hzgu.public.blob.vercel-storage.com/**"),
      new URL("https://mvrkldmanjesbxos.public.blob.vercel-storage.com/**"),
    ],
  },
  pageExtensions: ["ts", "tsx"],
  partialPrefetching: true,
  reactCompiler: true,
  serverExternalPackages: ["esbuild"],
  turbopack: {
    resolveAlias: databaseUrlAlias(),
    rules: { ...tailwindRules, "*.md": { as: "*.js", loaders: ["raw-loader"] } },
  },
  typedRoutes: true,
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
