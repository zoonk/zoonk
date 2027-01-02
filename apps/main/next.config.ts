import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { MISSING_FILE_REWRITE, MISSING_PAGE_REWRITE } from "@zoonk/learner-web/i18n/page-rules";
import { createLearnerNextConfig, withSiteSheet } from "@zoonk/learner-web/next-config";
import { getMarkdownHeaders, getMarkdownRewrites } from "@zoonk/page-markdown/next-config";
import { BUILD_ADAPTER_PATH, SENTRY_BUILD_OPTIONS } from "@zoonk/utils/build-options";
import { mainCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type NextConfig } from "next";
import { writeSiteSheetSources } from "./site-sheet";
import { PAGE_REDIRECTS, PAGE_REWRITES } from "./src/lib/page-routes";
import exampleMapPictures from "./src/lib/public/examples/mind-maps/pictures.json" with { type: "json" };
import { MARKDOWN_SITE } from "./src/lib/public/markdown-site";

const localePrefixes = ["", `/:locale(${SUPPORTED_LOCALES.join("|")})`];

const oldStartRedirects = localePrefixes.flatMap((prefix) => [
  {
    destination: `${prefix}/start?goal=:prompt`,
    permanent: true,
    source: `${prefix}/start/learn/:prompt`,
  },
  {
    destination: `${prefix}/start`,
    permanent: true,
    source: `${prefix}/start/:page(learn|speak|exam)/:rest*`,
  },
]);

/** `/help` is the address people guess for `/support`; the others are pages another one took over. */
const movedPageRedirects = localePrefixes.flatMap((prefix) => [
  { destination: `${prefix}/settings/appearance`, permanent: true, source: `${prefix}/language` },
  { destination: `${prefix}/learn`, permanent: true, source: `${prefix}/today` },
  { destination: `${prefix}/learn`, permanent: true, source: `${prefix}/my` },
  { destination: `${prefix}/support`, permanent: true, source: `${prefix}/help` },
  ...["how-you-learn", "memory"].map((page) => ({
    destination: `${prefix}/settings/about-you`,
    permanent: true,
    source: `${prefix}/settings/${page}`,
  })),
  { destination: `${prefix}/buddy`, permanent: true, source: `${prefix}/buddy/earlier-questions` },
  { destination: `${prefix}/brands`, permanent: true, source: `${prefix}/following` },
  { destination: `${prefix}/lessons`, permanent: true, source: `${prefix}/completed-lessons` },
  { destination: `${prefix}/learn`, permanent: true, source: `${prefix}/logbook` },
  { destination: `${prefix}/mistakes`, permanent: true, source: `${prefix}/pattern/:pattern` },
  {
    destination: `${prefix}/features/trickster`,
    permanent: true,
    source: `${prefix}/features/challenges`,
  },
  {
    destination: `${prefix}/lessons?tab=saved`,
    permanent: true,
    source: `${prefix}/saved-lessons`,
  },
]);

/** A course page's rewrites lead to one of these, which have no address of their own. */
const courseRouteRedirects = localePrefixes.flatMap((prefix) =>
  ["copy", "crawler"].map((route) => ({
    destination: `${prefix}/b/:page*`,
    permanent: true,
    source: `${prefix}/${route}/b/:page*`,
  })),
);

/** `/@name` is rewritten to one of these, which have no address of their own. */
const personRouteRedirects = localePrefixes.flatMap((prefix) =>
  ["people", "readers"].map((route) => ({
    destination: `${prefix}/@:username/:page*`,
    permanent: true,
    source: `${prefix}/${route}/:username/:page*`,
  })),
);

/** Link previews made before share cards moved still hold their old addresses. */
const oldShareCardRedirects = localePrefixes.flatMap((prefix) => [
  { destination: `${prefix}/share-card`, permanent: true, source: `${prefix}/opengraph-image` },
  ...["", "/ch/:chapter", "/ch/:chapter/l/:lesson"].map((page) => ({
    destination: `${prefix}/b/:brand/c/:course/share-card`,
    permanent: true,
    source: `${prefix}/b/:brand/c/:course${page}/opengraph-image-:id`,
  })),
]);

/** Its URL carries a token that turns a learner's email reminders off. */
const unsubscribePageHeaders = localePrefixes.map((prefix) => ({
  headers: [
    { key: "Cache-Control", value: "no-store" },
    { key: "Referrer-Policy", value: "no-referrer" },
  ],
  source: `${prefix}/study-reminders/unsubscribe`,
}));

/**
 * Only the files in `public`: a copy of a person's share card would outlive their page. They're
 * optimized without a query string, except the example mind maps, which are asked for by their
 * content's hash so a redrawn file at the same path isn't served from the cache.
 */
const localImagePatterns = [
  ...["catalog", "instruments", "marketing"].map((folder) => ({
    pathname: `/${folder}/**`,
    search: "",
  })),
  ...Object.values(exampleMapPictures)
    .flatMap((maps): ({ url: string; version: string } | null)[] => Object.values(maps))
    .filter((picture) => picture !== null)
    .map(({ url, version }) => ({ pathname: url, search: `?v=${version}` })),
];

/** A still's file name carries its content's hash, so a browser keeps it for good. */
const stillHeaders = [
  {
    headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    source: "/marketing/stills/:path*",
  },
];

const learner = createLearnerNextConfig({ app: "main" });

const nextConfig: NextConfig = {
  ...learner.nextConfig,
  adapterPath: BUILD_ADAPTER_PATH,
  cacheLife: mainCatalogCacheLife,
  experimental: {
    ...learner.nextConfig.experimental,
    // The root layout sits under `[lang]`, so URLs no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    instantInsights: { validationLevel: "experimental-error" },
  },
  headers: async () => [
    ...(await learner.nextConfig.headers()),
    ...unsubscribePageHeaders,
    ...stillHeaders,
    ...getMarkdownHeaders(MARKDOWN_SITE),
  ],
  images: { ...learner.nextConfig.images, localPatterns: localImagePatterns },
  // fontconfig finds the shaping fonts through fonts.conf, which no import reaches.
  outputFileTracingIncludes: {
    "/\\[lang\\]/c/\\[code\\]/image/\\[variant\\]": ["../../packages/core/src/images/fonts/**/*"],
  },
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  redirects: async () => [
    ...oldStartRedirects,
    ...movedPageRedirects,
    ...oldShareCardRedirects,
    ...courseRouteRedirects,
    ...personRouteRedirects,
    ...PAGE_REDIRECTS,
  ],
  rewrites: async () => {
    const { beforeFiles, ...rewrites } = await learner.nextConfig.rewrites();

    return {
      ...rewrites,
      afterFiles: [MISSING_FILE_REWRITE],
      beforeFiles: [...PAGE_REWRITES, ...beforeFiles, ...getMarkdownRewrites(MARKDOWN_SITE)],
      fallback: [MISSING_PAGE_REWRITE],
    };
  },
};

const withMDX = createMDX();

const config = withSentryConfig(learner.withNextIntl(withMDX(nextConfig)), {
  ...SENTRY_BUILD_OPTIONS,
  project: "zoonk",
});

export default withSiteSheet(config, writeSiteSheetSources);
