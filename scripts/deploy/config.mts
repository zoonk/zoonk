/**
 * Vercel builds on the Node 26 its project setting names, so pnpm skips downloading devEngines' runtime.
 * The API's workflows carry the browser that lays out lesson drawings, 73 MB packed, which takes
 * their function past the 250 MB a function gets without asking.
 */
export const BUILD_ENV = {
  PNPM_CONFIG_RUNTIME: "false",
  VERCEL_SUPPORT_LARGE_FUNCTIONS: "1",
  ZOONK_TRIM_BUILD_CACHE: "1",
};

export const PROJECTS = [
  {
    app: "api",
    database: true,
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
    get id() {
      return requiredEnv("VERCEL_PROJECT_ID_SCHOOLS");
    },
    name: "zoonk-schools",
    productionDomain: "schools.zoonk.com",
    stagingDomain: "schools.zoonk.dev",
  },
] as const;

export function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing ${name}`);
  }

  return value;
}
