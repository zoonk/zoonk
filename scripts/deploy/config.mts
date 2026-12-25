/** Vercel builds on the Node 26 its project setting names, so pnpm skips downloading devEngines' runtime. */
export const BUILD_ENV = { PNPM_CONFIG_RUNTIME: "false", ZOONK_TRIM_BUILD_CACHE: "1" };

/**
 * `fromNothing`: continuing from an older saved build with much new code keeps both in memory, which took more than
 * the 8 GB of Vercel's Standard machine. These two build from nothing each time, in the same memory as their release.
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
    fromNothing: false,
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
