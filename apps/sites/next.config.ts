import { withSentryConfig } from "@sentry/nextjs/config";
import { createLearnerNextConfig } from "@zoonk/learner-web/next-config";
import { BUILD_ADAPTER_PATH, SENTRY_BUILD_OPTIONS } from "@zoonk/utils/build-options";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { MAIN_URL } from "@zoonk/utils/url";
import { type NextConfig } from "next";
import { writeSiteSheetSources } from "./site-sheet";

writeSiteSheetSources({ everything: process.env.NODE_ENV === "development" });

/** The account covers every site, so what isn't about one company's lessons stays on zoonk.com, where any link to it leads. */
const ACCOUNT_PAGES = [
  "activity",
  "certificates",
  "collection",
  "energy",
  "level",
  "mind-maps",
  "mind-maps/:id([0-9a-f-]{36})",
  "patterns",
  "profile",
  "score",
  "settings/about-you/:question*",
  "stats",
  "support",
];

const localePrefixes = ["", `/:locale(${SUPPORTED_LOCALES.join("|")})`];

const accountRedirects = localePrefixes.flatMap((prefix) =>
  ACCOUNT_PAGES.map((page) => ({
    destination: `${MAIN_URL}${prefix}/${page.replace(/\(.*\)/u, "")}`,
    permanent: false,
    source: `${prefix}/${page}`,
  })),
);

const movedPageRedirects = localePrefixes.map((prefix) => ({
  destination: `${prefix}/learn`,
  permanent: true,
  source: `${prefix}/today`,
}));

/** The seed's lessons have their pictures in Main; real ones have a whole address. */
const seedPictureRedirect = {
  destination: `${MAIN_URL}/lesson-icons/:file`,
  permanent: false,
  source: "/lesson-icons/:file",
};

/** What's new in each product is on its own page. */
const newsRedirects = ["", `/:locale(${SUPPORTED_LOCALES.join("|")})`].map((prefix) => ({
  destination: `${prefix}/products`,
  permanent: true,
  source: `${prefix}/news`,
}));

const learner = createLearnerNextConfig({
  apiOnOwnOrigin: true,
  app: "sites",
  routeBase: "/:host",
});

const nextConfig: NextConfig = {
  ...learner.nextConfig,
  adapterPath: BUILD_ADAPTER_PATH,
  // Every company's site is its own origin, and local ones are `<name>.localhost`.
  allowedDevOrigins: ["*.localhost"],
  cacheLife: appCatalogCacheLife,
  experimental: {
    ...learner.nextConfig.experimental,
    // The root layout sits under `[lang]`, so URLs no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    // A month of support tickets is one file. Vercel takes no larger request.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  pageExtensions: ["ts", "tsx"],
  redirects: async () => [
    ...accountRedirects,
    ...movedPageRedirects,
    ...newsRedirects,
    seedPictureRedirect,
  ],
};

export default withSentryConfig(learner.withNextIntl(nextConfig), {
  ...SENTRY_BUILD_OPTIONS,
  project: "zoonk-sites",
});
