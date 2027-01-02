/**
 * Vercel builds on the Node 26 its project setting names, so pnpm skips downloading devEngines'
 * runtime. The API's workflows carry the browser that lays out lesson drawings, which takes their
 * function past the 250 MB a function gets without asking.
 *
 * `saves`: Vercel keeps the build for the next one to continue from. Next's configs read the same
 * setting, so a build that isn't kept writes no Turbopack cache.
 */
export function getBuildEnv({ saves }: { saves: boolean }): Record<string, string> {
  return {
    PNPM_CONFIG_RUNTIME: "false",
    VERCEL_SUPPORT_LARGE_FUNCTIONS: "1",
    ...(saves ? { ZOONK_TRIM_BUILD_CACHE: "1" } : { VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD: "1" }),
  };
}

/**
 * `fromNothing`: not even a repeat preview continues from the one before. Turbopack holds the saved
 * build's work in memory beside its own, and with days of changes between the two, Sites runs out
 * of it. Teams is as big as Sites, and Brands and People compile in seconds, so they have nothing to gain.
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
  {
    app: "schools",
    database: true,
    fromNothing: true,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_SCHOOLS");
    },
    name: "zoonk-schools",
    productionDomain: "schools.zoonk.com",
    stagingDomain: "schools.zoonk.dev",
  },
  {
    app: "people",
    database: true,
    fromNothing: true,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_PEOPLE");
    },
    name: "zoonk-people",
    productionDomain: "people.zoonk.me",
    stagingDomain: "people.zoonk.dev",
  },
  {
    app: "teams",
    database: true,
    fromNothing: true,
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_TEAMS");
    },
    name: "zoonk-teams",
    productionDomain: "teams.zoonk.com",
    stagingDomain: "teams.zoonk.dev",
  },
] as const;

export function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing ${name}`);
  }

  return value;
}
