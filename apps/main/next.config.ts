import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { getPublicAppSecurityHeaders } from "@zoonk/core/security/headers";
import { databaseUrlAlias } from "@zoonk/db/next-config";
import { getBuildCatalogs } from "@zoonk/i18n/build-catalogs";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { mainCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { writeSiteSheetSources } from "./site-sheet";
import exampleMapPictures from "./src/lib/public/examples/mind-maps/pictures.json" with { type: "json" };

const CACHE_IMAGE_DAYS = 30;

const isE2E = process.env.E2E_TESTING === "true";

writeSiteSheetSources({ everything: process.env.NODE_ENV === "development" });
const catalogs = getBuildCatalogs({ app: "main", e2e: isE2E });

const e2eAliases: Record<string, string> = isE2E
  ? {
      "@zoonk/ai/tasks/language/assess-pronunciation":
        "../../packages/e2e/src/pronunciation-grader.ts",
      "@zoonk/ai/tasks/language/gemini-live/gemini-live-session":
        "../../packages/e2e/src/live-call-providers.ts",
      "@zoonk/ai/tasks/language/gpt-live/gpt-live-session":
        "../../packages/e2e/src/live-call-providers.ts",
      "@zoonk/ai/tasks/language/transcribe-speech":
        "../../packages/e2e/src/pronunciation-grader.ts",
      "@zoonk/auth": "../../packages/auth/src/e2e.ts",
    }
  : {};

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
  { destination: `${prefix}/today`, permanent: true, source: `${prefix}/my` },
  { destination: `${prefix}/support`, permanent: true, source: `${prefix}/help` },
  ...["how-you-learn", "memory"].map((page) => ({
    destination: `${prefix}/settings/about-you`,
    permanent: true,
    source: `${prefix}/settings/${page}`,
  })),
  { destination: `${prefix}/buddy`, permanent: true, source: `${prefix}/buddy/earlier-questions` },
  { destination: `${prefix}/lessons`, permanent: true, source: `${prefix}/completed-lessons` },
  { destination: `${prefix}/today`, permanent: true, source: `${prefix}/logbook` },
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

/** The proxy rewrites a course page in another app language to its copy route, which has no address of its own. */
const copyRouteRedirects = localePrefixes.map((prefix) => ({
  destination: `${prefix}/b/:page*`,
  permanent: true,
  source: `${prefix}/copy/b/:page*`,
}));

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
 * Local pictures are optimized without a query string, except the example mind maps, which are
 * asked for by their content's hash so a redrawn file at the same path isn't served from the cache.
 */
const localImagePatterns = [
  { pathname: "/**", search: "" },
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

/**
 * A request with neither a session cookie nor a bearer token is a visitor, so its summary is the one
 * drawn at build: most of these reads come from people and crawlers who never signed in, and each
 * started a function.
 */
const visitorSummaryRewrite = {
  destination: "/api/learner/summary/visitor",
  missing: [
    ...[true, false].map((secure) => ({
      key: getSessionCookieName({ secure }),
      type: "cookie" as const,
    })),
    { key: "authorization", type: "header" as const },
  ],
  source: "/api/learner/summary",
};

const nextConfig: NextConfig = {
  cacheComponents: true,
  cacheLife: mainCatalogCacheLife,
  distDir: isE2E ? ".next-e2e" : ".next",
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    authInterrupts: true,
    exposeTestingApiInProductionBuild: isE2E,
    // The root layout sits under `[lang]`, so URLs no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    instantInsights: { validationLevel: "experimental-error" },
    prerenderEarlyExit: false,
    requestInsights: true,
    turbopackFileSystemCacheForBuild: true,
    turbopackRustReactCompiler: true,
    typedEnv: true,
    ...localNextBuildExperimental(),
  },
  headers: async () => [
    ...(await getPublicAppSecurityHeaders()),
    ...unsubscribePageHeaders,
    ...stillHeaders,
  ],
  images: {
    localPatterns: localImagePatterns,
    minimumCacheTTL: 60 * 60 * 24 * CACHE_IMAGE_DAYS,
    remotePatterns: [
      new URL("https://to3kaoi21m60hzgu.public.blob.vercel-storage.com/**"),
      new URL("https://mvrkldmanjesbxos.public.blob.vercel-storage.com/**"),
    ],
  },
  logging: { browserToTerminal: true },
  // fontconfig finds the shaping fonts through fonts.conf, which no import reaches.
  outputFileTracingIncludes: {
    "/\\[lang\\]/c/\\[code\\]/image/\\[variant\\]": [
      "./src/lib/certificates/fonts/**/*",
      "../../packages/core/src/images/fonts/**/*",
    ],
  },
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  partialPrefetching: true,
  reactCompiler: true,
  redirects: async () => [
    ...oldStartRedirects,
    ...movedPageRedirects,
    ...oldShareCardRedirects,
    ...copyRouteRedirects,
  ],
  // Plan prefetches its subject links together. Direct visits and other pages need just one subject.
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: [
      visitorSummaryRewrite,
      {
        destination: "/:lang/plan/subjects/:subject",
        has: [
          { key: "sec-fetch-dest", type: "header", value: "empty" },
          { key: "referer", type: "header", value: "https?://[^/]+/(?:[^/]+/)?plan/?(?:[?].*)?" },
        ],
        source: "/:lang/plan/:subject",
      },
    ],
    fallback: [],
  }),
  // Mediabunny detects duplicate initialization across the RSC and SSR bundles.
  serverExternalPackages: ["mediabunny"],
  turbopack: {
    resolveAlias: { ...databaseUrlAlias(), ...e2eAliases },
    rules: { ...tailwindRules, ...catalogs.rules, "*.md": { as: "*.js", loaders: ["raw-loader"] } },
  },
  typedRoutes: true,
  typescript: { ignoreBuildErrors: true },
};

const withMDX = createMDX();

/**
 * `extract` compiles `useExtracted` calls, which a production build can't run without.
 * `eloqnt extract` (`pnpm i18n:extract`) writes the catalogs, so with no `locales` the app only
 * reads them. Development skips precompiling, so a string the catalogs don't have yet still fills
 * in its placeholders.
 */
const withNextIntl = createNextIntlPlugin({
  experimental: {
    extract: { path: "./messages" },
    messages: {
      format: "po",
      locales: [],
      path: catalogs.paths,
      precompile: process.env.NODE_ENV !== "development",
      sourceLocale: "en",
    },
    srcPath: "./src",
  },
  requestConfig: "./src/i18n/request.ts",
});

export default withSentryConfig(withNextIntl(withMDX(nextConfig)), {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  project: "zoonk",
  silent: true,
  widenClientFileUpload: true,
});
