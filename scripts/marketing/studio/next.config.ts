import { tailwindRules } from "@zoonk/ui/turbopack";
import { mainCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import createNextIntlPlugin from "next-intl/plugin";
import { writeSiteSheetSources } from "../../../apps/main/site-sheet";

// The studio draws with Main's sheets, which a fresh checkout has no lists for until Main runs.
writeSiteSheetSources({ everything: true });

const withIntl = createNextIntlPlugin({
  experimental: {
    extract: { path: "./messages" },
    messages: {
      format: "po",
      locales: [],
      path: [
        "./messages",
        "../../../apps/main/messages",
        "../../../apps/schools/messages",
        "../../../packages/brand-prices/messages",
        "../../../packages/editor/messages",
        "../../../packages/learner-web/messages",
        "../../../packages/player/messages",
        "../../../packages/learn/messages",
      ],
      precompile: false,
      sourceLocale: "en",
    },
    srcPath: ["./src", "../../../apps/main/src", "../../../apps/schools/src"],
  },
  requestConfig: "./src/request.ts",
});
export default withIntl({
  agentRules: false,
  cacheLife: mainCatalogCacheLife,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
  turbopack: {
    rules: {
      ...tailwindRules,
      "*.ts": {
        condition: { all: [{ path: /apps\/schools\/src\//u }, { content: /^"use server"/u }] },
        loaders: ["./no-actions.mts"],
        type: "ecmascript",
      },
    },
  },
});
