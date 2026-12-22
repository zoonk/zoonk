import { createLearnerNextConfig } from "@zoonk/learner-web/next-config";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { type NextConfig } from "next";
import { writeSiteSheetSources } from "./site-sheet";

writeSiteSheetSources({ everything: process.env.NODE_ENV === "development" });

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
  pageExtensions: ["ts", "tsx"],
};

export default learner.withNextIntl(nextConfig);
