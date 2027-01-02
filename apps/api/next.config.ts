import { withSentryConfig } from "@sentry/nextjs/config";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { SENTRY_HOOK_ALIAS } from "@zoonk/core/analytics/sentry-next-config";
import { LOOK_FILES } from "@zoonk/core/brands/look/next-config";
import { DRAWING_FILES, DRAWING_PACKAGES } from "@zoonk/core/library/drawings/next-config";
import { DOCUMENT_READERS, DOCUMENT_READER_FILES } from "@zoonk/core/library/sources/next-config";
import { getPublicAppSecurityHeaders } from "@zoonk/core/security/headers";
import { databaseUrlAlias } from "@zoonk/db/next-config";
import { getBuildCatalogs } from "@zoonk/i18n/build-catalogs";
import { getNextIntlOptions } from "@zoonk/i18n/next-intl-options";
import { writeKitSources } from "@zoonk/ui/sheet-sources";
import { tailwindRules } from "@zoonk/ui/turbopack";
import { BUILD_ADAPTER_PATH, SENTRY_BUILD_OPTIONS } from "@zoonk/utils/build-options";
import { appCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { localNextBuildExperimental } from "@zoonk/utils/local-next-build";
import { LOCALE_COOKIE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type AuthLoginError } from "@zoonk/utils/origin";
import { type NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { withWorkflow } from "workflow/next";
import { AUTH_BASE_PATH } from "./src/lib/auth-base-path";

/**
 * Every workflow run evaluates the workflow bundle, and following imports into dependencies adds AI
 * SDK providers and Sandbox classes no workflow body uses. `withWorkflow` reads this only from the
 * environment. The SDK's own steps (`start`, `Run`'s methods) still register, since `run-token.ts`'s
 * steps import them and `withWorkflow` compiles them.
 */
process.env.WORKFLOW_DISCOVER_NODE_MODULES ??= "0";

const isE2E = process.env.E2E_TESTING === "true";

writeKitSources({ app: import.meta.dirname, everything: process.env.NODE_ENV === "development" });

const catalogs = getBuildCatalogs({ app: "api", e2e: isE2E });

const AUTH_PAGE = "/auth/:page(connect|login|otp|passkey|setup|untrusted-origin)";
const LOCALE = `(?<locale>${SUPPORTED_LOCALES.join("|")})`;
const LOCALIZED_AUTH_PAGE = "/auth/:locale/:page";
const LOCALE_QUERY = { key: "locale", type: "query", value: LOCALE } as const;
const LOCALE_COOKIE_MATCH = { key: LOCALE_COOKIE, type: "cookie", value: LOCALE } as const;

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

/** A login that starts over has its own page, so what happened is there from the first paint. */
function toLoginErrorRewrites(error: AuthLoginError) {
  const query = { key: "error", type: "query" as const, value: error };

  return [
    { has: [LOCALE_QUERY, query], source: "/auth/login" },
    { has: [LOCALE_COOKIE_MATCH, query], source: "/auth/login" },
    { has: [query], source: `/auth/:locale(${SUPPORTED_LOCALES.join("|")})/login` },
  ].map((rule) => ({ ...rule, destination: `/auth/:locale/login/${error}` }));
}

/**
 * What sign-in goes back to names a company's site, or zoonk.com's step that leads to one, so the
 * company's own screen is there from the first paint.
 */
const COMPANY_QUERY = {
  key: "redirectTo",
  type: "query" as const,
  value: String.raw`(?:https?://[a-z0-9-]+\.(?:zoonk\.app|localhost)[:/].*|.*api(?:/|%2[Ff])site-login.*)`,
};

const COMPANY_AUTH_PAGE = "/auth/:page(login|otp|passkey|setup)";

const companyAuthRewrites = [
  { has: [LOCALE_QUERY, COMPANY_QUERY], source: COMPANY_AUTH_PAGE },
  { has: [LOCALE_COOKIE_MATCH, COMPANY_QUERY], source: COMPANY_AUTH_PAGE },
  {
    has: [COMPANY_QUERY],
    source: `/auth/:locale(${SUPPORTED_LOCALES.join("|")})/:page(login|otp|passkey|setup)`,
  },
].map((rule) => ({ ...rule, destination: "/auth/:locale/:page/company" }));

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
    source: `/auth/:locale(${SUPPORTED_LOCALES.join("|")})/:page(claim|connect|login|otp|passkey|setup|untrusted-origin)`,
  },
];

const e2eAliases: Record<string, string> = isE2E
  ? {
      "@zoonk/ai/_utils/block-test-gateway-fetch": "./e2e/gateway-fetch.ts",
      "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session":
        "../../packages/e2e/src/live-call-providers.ts",
      "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session":
        "../../packages/e2e/src/live-call-providers.ts",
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

/** What prints a school's papers: a browser, its fonts and the paper's styles. */
const PAPER_FILES = [
  "../../node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/*",
  "../../node_modules/.pnpm/playwright-core@*/node_modules/playwright-core/browsers.json",
  "../../packages/core/src/images/fonts/**/*",
  "../../packages/print/fonts/**/*",
  "../../packages/print/src/print.css",
  "../../packages/ui/src/styles/math.css",
];

/** What running and laying out a lesson's drawing, or a company's home page, loads from disk. */
const DRAWING_RUNTIME = [
  ...DRAWING_FILES,
  ...LOOK_FILES,
  "../../packages/core/src/images/fonts/**/*",
  "../../packages/core/node_modules/quickjs-wasi/package.json",
  "../../node_modules/.pnpm/quickjs-wasi@*/node_modules/quickjs-wasi/**",
];

const nextConfig: NextConfig = {
  adapterPath: BUILD_ADAPTER_PATH,
  cacheComponents: true,
  cacheLife: appCatalogCacheLife,
  distDir: isE2E ? ".next-e2e" : ".next",
  env: { NEXT_PUBLIC_AUTH_BASE_PATH: AUTH_BASE_PATH, ZOONK_APP: "api" },
  experimental: {
    agentFeedback: true,
    // Dependency upgrades go through the weekly update, so `next dev` adds no upgrade reminders to AGENTS.md.
    agentUpgrade: false,
    authInterrupts: true,
    // The root layouts sit under `auth/[locale]`, so URLs no route matches need `app/global-not-found.tsx`.
    globalNotFound: true,
    // Apps open the auth pages in a new document, so a navigation between them has no instant bar to meet.
    instantInsights: { validationLevel: "manual-warning" },
    prerenderEarlyExit: false,
    requestInsights: true,
    turbopackFileSystemCacheForBuild: !process.env.VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD,
    turbopackRustReactCompiler: true,
    typedEnv: true,
    ...localNextBuildExperimental(),
  },
  headers: async () => [...getPublicAppSecurityHeaders(), ...authLocaleCookies],
  // The PDF renderer, lesson code checks and lesson drawings load native and WebAssembly assets from
  // disk, and lesson diagrams their fonts, which fontconfig finds through fonts.conf.
  outputFileTracingIncludes: {
    "/.well-known/workflow/**": [...DOCUMENT_READER_FILES, ...DRAWING_RUNTIME, ...PROGRAM_RUNTIMES],
    "/internal/company-look": DRAWING_RUNTIME,
    // A company's words on a lesson's drawing are laid out again as they're published, or suggested by its AI.
    "/internal/drawn-lessons": DRAWING_RUNTIME,
    // Report cards and class diaries are printed by a browser of our own.
    "/internal/school-diaries": PAPER_FILES,
    "/internal/school-papers": PAPER_FILES,
    "/mcp": DRAWING_RUNTIME,
    // A staff person's edited drawing runs and is laid out as they check and propose it.
    "/staff/content-fixes/**": DRAWING_RUNTIME,
    "/staff/drawn-lessons/**": DRAWING_RUNTIME,
    "/v1/companies/**": DRAWING_RUNTIME,
  },
  partialPrefetching: true,
  reactCompiler: true,
  rewrites: async () => ({
    afterFiles: [],
    beforeFiles: [
      ...signedInRewrites,
      ...toLoginErrorRewrites("failed"),
      ...companyAuthRewrites,
      ...toLoginErrorRewrites("expired"),
      ...authPageRewrites,
      { destination: OPEN_AUTH_PAGE, source: AUTH_PAGE },
    ],
    fallback: [],
  }),
  serverExternalPackages: [...DOCUMENT_READERS, ...DRAWING_PACKAGES],
  turbopack: {
    resolveAlias: {
      ...databaseUrlAlias(),
      ...SENTRY_HOOK_ALIAS,
      "@zoonk/ai/_utils/no-ai-spend-gateway-fetch": "./src/lib/no-ai-spend-gateway-fetch.ts",
      ...e2eAliases,
    },
    rules: { ...tailwindRules, ...catalogs.rules, "*.md": { type: "text" } },
  },
  typedRoutes: true,
  typescript: { ignoreBuildErrors: true },
};

const withNextIntl = createNextIntlPlugin(getNextIntlOptions(catalogs.paths));

export default withSentryConfig(withWorkflow(withNextIntl(nextConfig)), {
  ...SENTRY_BUILD_OPTIONS,
  project: "zoonk-api",
});
