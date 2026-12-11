import { withSentryConfig } from "@sentry/nextjs/config";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { getPublicAppSecurityHeaders } from "@zoonk/core/security/headers";
import { databaseUrlAlias } from "@zoonk/db/next-config";
import { getBuildCatalogs } from "@zoonk/i18n/build-catalogs";
import { pageStylesAliases, writePageStyles } from "@zoonk/ui/page-styles/build";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { LOCALE_COOKIE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { AUTH_LOGIN_EXPIRED_ERROR } from "@zoonk/utils/origin";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { withWorkflow } from "workflow/next";
import { E2E_MAIN_APP_URL } from "./e2e/main-app-url";
import { AUTH_BASE_PATH } from "./src/lib/auth-base-path";

const isE2E = process.env.E2E_TESTING === "true";
const FULL_SHEET = "./src/app/globals.css";
const catalogs = getBuildCatalogs({ app: "api", e2e: isE2E });

const AUTH_PAGE = "/auth/:page(login|otp|setup|untrusted-origin)";
const LOCALE = `(?<locale>${SUPPORTED_LOCALES.join("|")})`;
const LOCALIZED_AUTH_PAGE = "/auth/:locale/:page";
const LOCALE_QUERY = { key: "locale", type: "query", value: LOCALE } as const;
const LOCALE_COOKIE_MATCH = { key: LOCALE_COOKIE, type: "cookie", value: LOCALE } as const;
const EXPIRED_QUERY = { key: "error", type: "query", value: AUTH_LOGIN_EXPIRED_ERROR } as const;

const OPEN_AUTH_PAGE = "/auth/open/:page";

/**
 * A browser that may already be signed in asks first, so it goes on to the app without seeing the
 * form. A Server Action posted from the form stays on the page.
 */
const signedInRewrites = [true, false].map((secure) => ({
  destination: OPEN_AUTH_PAGE.replace(":page", "login"),
  // A value without a named group, or Next would pass the cookie on in the destination's query.
  has: [{ key: getSessionCookieName({ secure }), type: "cookie", value: ".+" } as const],
  missing: [
    { key: "error", type: "query" } as const,
    { key: "next-action", type: "header" } as const,
  ],
  source: "/auth/login",
}));

/**
 * Apps link to `/auth/login?locale=…`, and pages from an earlier deployment to the other pages without
 * a locale. The routing layer picks the page prerendered in that language, so no function runs
 * before the CDN answers; any other visit asks `OPEN_AUTH_PAGE` for the browser's.
 */
const authPageRewrites = [LOCALE_QUERY, LOCALE_COOKIE_MATCH].map((has) => ({
  destination: LOCALIZED_AUTH_PAGE,
  has: [has],
  source: AUTH_PAGE,
}));

/** An expired sign-in has its own prerendered page, so the notice is there from the first paint. */
const expiredLoginRewrites = [
  { has: [LOCALE_QUERY, EXPIRED_QUERY], source: "/auth/login" },
  { has: [LOCALE_COOKIE_MATCH, EXPIRED_QUERY], source: "/auth/login" },
  { has: [EXPIRED_QUERY], source: `/auth/:locale(${SUPPORTED_LOCALES.join("|")})/login` },
].map((rule) => ({ ...rule, destination: "/auth/:locale/login/expired" }));

const REMEMBER_LOCALE = [
  { key: "Set-Cookie", value: `${LOCALE_COOKIE}=:locale; Path=/; SameSite=Lax` },
];

/**
 * Auth emails and route handlers have no locale in their path, so they read the one the screen the
 * learner opened was in.
 */
const authLocaleCookies = [
  { has: [LOCALE_QUERY], headers: REMEMBER_LOCALE, source: AUTH_PAGE },
  {
    headers: REMEMBER_LOCALE,
    source: `/auth/:locale(${SUPPORTED_LOCALES.join("|")})/:page(login|otp|setup|untrusted-origin)`,
  },
];

const e2eAliases: Record<string, string> = isE2E
  ? {
      "@zoonk/ai/_utils/block-test-gateway-fetch": "./e2e/gateway-fetch.ts",
      "@zoonk/ai/tasks/language/live-call-session": "../../packages/e2e/src/live-call-provider.ts",
      "@zoonk/auth": "../../packages/auth/src/e2e.ts",
    }
  : {};

/** Python, JavaScript and SQL, which lesson checks run activities' programs in. */
const PROGRAM_RUNTIMES = [
  "../../packages/core/node_modules/{pyodide,quickjs-wasi,sql.js}/package.json",
  "../../node_modules/.pnpm/pyodide@*/node_modules/{pyodide,ws}/**",
  "../../node_modules/.pnpm/quickjs-wasi@*/node_modules/quickjs-wasi/**",
  "../../node_modules/.pnpm/sql.js@*/node_modules/sql.js/{package.json,dist/sql-wasm.*}",
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  cacheLife: appCatalogCacheLife,
  distDir: isE2E ? ".next-e2e" : ".next",
  env: {
    NEXT_PUBLIC_AUTH_BASE_PATH: AUTH_BASE_PATH,
    ZOONK_APP: "api",
    // Prerendered auth pages link to the main app as the build knew it, so the API's own E2E build
    // names the address its server runs with, as deployments and Main's E2E do.
    ...(isE2E && !process.env.MAIN_APP_URL ? { MAIN_APP_URL: E2E_MAIN_APP_URL } : {}),
  },
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    authInterrupts: true,
    // Apps open the auth pages in a new document, so a navigation between them has no instant bar to meet.
    instantInsights: { validationLevel: "manual-warning" },
    prerenderEarlyExit: false,
    requestInsights: true,
    turbopackFileSystemCacheForBuild: !process.env.VERCEL,
    turbopackRustReactCompiler: true,
    typedEnv: true,
  },
  headers: async () => [...(await getPublicAppSecurityHeaders()), ...authLocaleCookies],
  // The PDF renderer and lesson code checks load native and WebAssembly assets from disk.
  outputFileTracingIncludes: {
    "/.well-known/workflow/**": [
      "../../packages/core/node_modules/pdfjs-dist/package.json",
      "../../node_modules/.pnpm/pdfjs-dist@*/node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/**",
      "../../node_modules/.pnpm/pdfjs-dist@*/node_modules/@napi-rs/canvas",
      "../../node_modules/.pnpm/@napi-rs+canvas@*/node_modules/@napi-rs/**",
      "../../node_modules/.pnpm/@napi-rs+canvas-*@*/node_modules/@napi-rs/**",
      ...PROGRAM_RUNTIMES,
    ],
  },
  partialPrefetching: true,
  reactCompiler: true,
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: [
      ...signedInRewrites,
      ...expiredLoginRewrites,
      ...authPageRewrites,
      { destination: OPEN_AUTH_PAGE, source: AUTH_PAGE },
    ],
    fallback: [],
  }),
  serverExternalPackages: ["pdfjs-dist"],
  turbopack: {
    resolveAlias: {
      ...databaseUrlAlias(),
      "@zoonk/ai/_utils/no-ai-spend-gateway-fetch": "./src/lib/no-ai-spend-gateway-fetch.ts",
      ...e2eAliases,
      ...pageStylesAliases({ dev: process.env.NODE_ENV === "development", fullSheet: FULL_SHEET }),
    },
    rules: { ...tailwindRules, ...catalogs.rules, "*.md": { as: "*.js", loaders: ["raw-loader"] } },
  },
  typedRoutes: true,
  typescript: { ignoreBuildErrors: true },
};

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
});

const config = withSentryConfig(withWorkflow(withNextIntl(nextConfig)), {
  bundleSizeOptimizations: { excludeDebugStatements: true },
  deterministicPrerenders: true,
  org: "zoonk",
  project: "zoonk-api",
  silent: true,
  widenClientFileUpload: true,
});

/** A build first writes each page's own stylesheet, so a hard load blocks only on what that page draws. */
export default async function apiConfig(...args: Parameters<typeof config>) {
  const [phase] = args;

  if (phase === PHASE_PRODUCTION_BUILD) {
    await writePageStyles({
      appRoot: import.meta.dirname,
      fullSheet: FULL_SHEET,
      theme: "./src/app/theme.css",
    });
  }

  // `withWorkflow` returns the config as a function of the phase.
  return config(...args);
}
