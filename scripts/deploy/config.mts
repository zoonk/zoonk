/**
 * Vercel builds on the Node 26 its project setting names, so pnpm skips downloading devEngines' runtime.
 * The API's workflows carry the browser that lays out lesson drawings, 73 MB packed, which takes
 * their function past the 250 MB a function gets without asking.
 */
export function getBuildEnv({ fromNothing }: { fromNothing: boolean }): Record<string, string> {
  return {
    PNPM_CONFIG_RUNTIME: "false",
    VERCEL_SUPPORT_LARGE_FUNCTIONS: "1",
    ...(fromNothing
      ? { VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD: "1" }
      : { ZOONK_TRIM_BUILD_CACHE: "1" }),
  };
}

/**
 * `fromNothing`: no build continues from a saved one, and none is saved. Turbopack keeps the saved
 * build in memory beside the new one, and with a release's worth of changes Sites took more than
 * 8 GB for the two. Brands compiles in seconds, so it has nothing to gain.
 */
export const PROJECTS = [
  {
    app: "api",
    database: true,
    fromNothing: false,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_API");
    },
    name: "zoonk-api",
    productionDomain: "api.zoonk.com",
    stagingDomain: "api.zoonk.dev",
  },
  {
    app: "main",
    database: true,
    fromNothing: false,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_MAIN");
    },
    name: "zoonk",
    productionDomain: "www.zoonk.com",
    stagingDomain: "main.zoonk.dev",
  },
  {
    app: "admin",
    database: true,
    fromNothing: false,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_ADMIN");
    },
    name: "zoonk-admin",
    productionDomain: "admin.zoonk.com",
    stagingDomain: "admin.zoonk.dev",
  },
  {
    app: "brands",
    database: false,
    fromNothing: true,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_BRANDS");
    },
    name: "zoonk-brands",
    productionDomain: "brands.zoonk.com",
    stagingDomain: "brands.zoonk.dev",
  },
  {
    app: "sites",
    database: true,
    fromNothing: true,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_SITES");
    },
    name: "zoonk-sites",
    productionDomain: "sites.zoonk.app",
    stagingDomain: "sites.zoonk.dev",
  },
] as const;

export function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing ${name}`);
  }

  return value;
}
