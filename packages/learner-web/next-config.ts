import { availableParallelism } from "node:os";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { SENTRY_HOOK_ALIAS } from "@zoonk/core/analytics/sentry-next-config";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { getPublicAppSecurityHeaders } from "@zoonk/core/security/headers";
import { databaseUrlAlias } from "@zoonk/db/next-config";
import { getBuildCatalogs } from "@zoonk/i18n/build-catalogs";
import { getNextIntlOptions } from "@zoonk/i18n/next-intl-options";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { PHASE_PRODUCTION_SERVER } from "next/constants";

const CACHE_IMAGE_DAYS = 30;

const isE2E = process.env.E2E_TESTING === "true";

/**
 * CI throws the build its E2E suites run on away, so nothing reads its cache. Its source maps only
 * name the line of a page that fails to prerender, which a local `build:e2e` still does.
 */
const isThrowawayBuild = isE2E && Boolean(process.env.CI);

const e2eAliases: NonNullable<NonNullable<NextConfig["turbopack"]>["resolveAlias"]> = isE2E
  ? {
      // Only the server keeps files; a page sends one to the address the server gives it.
      "@vercel/blob": { browser: "@vercel/blob", default: "../../packages/e2e/src/blob-store.ts" },
      "@zoonk/ai/tasks/language/assess-pronunciation":
        "../../packages/e2e/src/pronunciation-grader.ts",
      "@zoonk/ai/tasks/language/transcribe-speech":
        "../../packages/e2e/src/pronunciation-grader.ts",
      "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session":
        "../../packages/e2e/src/live-call-providers.ts",
      "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session":
        "../../packages/e2e/src/live-call-providers.ts",
      "@zoonk/ai/tasks/people/check-page-words": "../../packages/e2e/src/page-words-checker.ts",
      "@zoonk/auth": "../../packages/auth/src/e2e.ts",
    }
  : {};

/**
 * A request with neither a session cookie nor a bearer token is a visitor, so its summary is the
 * one drawn at build: most of these reads come from people and crawlers who never signed in, and
 * this answers them without starting a function.
 */
const visitorSummaryRewrite = {
  destination: "/api/learner/summary/visitor",
  missing: [
    ...[true, false].map((secure) => ({
      key: getSessionCookieName({ secure }),
      type: "cookie" as const,
    })),
    { key: "authorization", type: "header" as const },
    { key: SITE_COOKIE, type: "cookie" as const },
  ],
  source: "/api/learner/summary",
};

/** Full plan prefetches its subject links together. Direct visits and other pages need just one subject. */
function planSubjectsRewrite(routeBase: string) {
  return {
    destination: `${routeBase}/:lang/plan/subjects/:subject`,
    has: [
      { key: "sec-fetch-dest", type: "header" as const, value: "empty" },
      {
        key: "referer",
        type: "header" as const,
        value: "https?://[^/]+/(?:[^/]+/)?plan/?(?:[?].*)?",
      },
    ],
    source: `${routeBase}/:lang/plan/:subject`,
  };
}

type LearnerApp = Parameters<typeof getBuildCatalogs>[0]["app"] &
  ("main" | "schools" | "sites" | "teams");

/**
 * What a Next.js app needs to serve the learner's screens, for it to extend with what's its own.
 * `apiOnOwnOrigin` sends the browser's API calls to the app's own `/v1`, for one that serves domains
 * the API doesn't take requests from. `camera` lets the app's own pages ask for it. `routeBase` is what its routes start with before the language, such as `/:host`.
 * `framed` is the one place of the app that anyone may frame.
 *
 * @public
 */
export function createLearnerNextConfig({
  apiOnOwnOrigin = false,
  app,
  camera = false,
  framed,
  routeBase = "",
}: {
  apiOnOwnOrigin?: boolean;
  app: LearnerApp;
  camera?: boolean;
  framed?: string;
  routeBase?: string;
}) {
  const catalogs = getBuildCatalogs({ app, e2e: isE2E });

  const nextConfig = {
    cacheComponents: true,
    distDir: isE2E ? ".next-e2e" : ".next",
    enablePrerenderSourceMaps: !isThrowawayBuild,
    env: { API_ON_OWN_ORIGIN: String(apiOnOwnOrigin), ZOONK_APP: app },
    experimental: {
      agentFeedback: true,
      // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
      agentUpgrade: false,
      authInterrupts: true,
      exposeTestingApiInProductionBuild: isE2E,
      prerenderEarlyExit: false,
      requestInsights: true,
      // Next writes the pages for any other address last, and at 25 a worker most workers would sit idle.
      staticGenerationMinPagesPerWorker: 1,
      turbopackFileSystemCacheForBuild:
        !isThrowawayBuild && !process.env.VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD,
      turbopackRustReactCompiler: true,
      // Off, each part of a screen that loads on demand brings its own copy of the code it shares.
      // Turbopack crashes on work it saved before this was on, so people's machines leave it off.
      turbopackServerSideNestedAsyncChunking: Boolean(process.env.CI || process.env.VERCEL),
      typedEnv: true,
      // Each worker prerenders one fixed slice of the pages, and some slices take much longer than
      // others, so one worker more than there are cores finishes sooner than Next's one fewer.
      ...(isThrowawayBuild ? { cpus: availableParallelism() + 1 } : {}),
      // Left unset otherwise, since `true` also publishes the browser's source maps.
      ...(isThrowawayBuild ? { turbopackSourceMaps: false } : {}),
      ...localNextBuildExperimental(),
    },
    headers: async () => getPublicAppSecurityHeaders({ camera, framed }),
    images: {
      minimumCacheTTL: 60 * 60 * 24 * CACHE_IMAGE_DAYS,
      remotePatterns: PUBLIC_IMAGE_HOSTS.map((host) => new URL(`https://${host}/**`)),
    },
    logging: { browserToTerminal: true },
    partialPrefetching: true,
    reactCompiler: true,
    rewrites: async () => ({
      afterFiles: [],
      beforeFiles: [visitorSummaryRewrite, planSubjectsRewrite(routeBase)],
      fallback: [],
    }),
    // Mediabunny detects duplicate initialization across the RSC and SSR bundles.
    serverExternalPackages: ["mediabunny"],
    turbopack: {
      resolveAlias: { ...databaseUrlAlias(), ...SENTRY_HOOK_ALIAS, ...e2eAliases },
      // Core's Server Actions reach prompts, which are Markdown files read as text.
      rules: { ...tailwindRules, ...catalogs.rules, "*.md": { type: "text" } },
    },
    typedRoutes: true,
    typescript: { ignoreBuildErrors: true },
  } satisfies NextConfig;

  const withNextIntl = createNextIntlPlugin(getNextIntlOptions(catalogs.paths));

  return { nextConfig, withNextIntl };
}

/**
 * Once built, the sheet is compiled, and reading the app's code again held up the first request.
 * @lintignore Each app's `next.config.ts` reads it.
 */
export function withSiteSheet(
  config: NextConfig,
  writeSiteSheetSources: (options: { everything: boolean }) => unknown,
) {
  return (phase: string): NextConfig => {
    if (phase !== PHASE_PRODUCTION_SERVER) {
      writeSiteSheetSources({ everything: process.env.NODE_ENV === "development" });
    }

    return config;
  };
}
