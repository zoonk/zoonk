import { createHmac } from "node:crypto";
import {
  type CourseCacheAccess,
  cacheEnvironment,
  getPreviewCacheAccess,
} from "./cache-environment.mts";
import { PROJECTS, requiredEnv } from "./config.mts";

export type Target = "preview" | "staging" | "production";
export type Project = (typeof PROJECTS)[number];

export type PreviewAccess = { brandPagesSecret: string; cache: CourseCacheAccess };

export function getProject(app: Project["app"]): Project {
  const project = PROJECTS.find((candidate) => candidate.app === app);

  if (!project) {
    throw new Error(`Missing the ${app} project`);
  }

  return project;
}

export async function getPreviewAccess(): Promise<PreviewAccess> {
  return {
    brandPagesSecret: createHmac("sha256", requiredEnv("DATABASE_URL"))
      .update("brand-pages-secret")
      .digest("hex"),
    cache: await getPreviewCacheAccess(),
  };
}

/**
 * Neon's URLs say `sslmode=require`, which pg 8 already treats as `verify-full` but warns about on
 * every boot, since pg 9 will stop verifying the certificate. Only the URL pg reads changes: Prisma's
 * CLI reads the unpooled one and would treat `verify-full` as `prefer`, falling back to plain TCP.
 */
function withVerifiedCertificate(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

export type AppUrls = {
  adminAppUrl: string;
  apiUrl: string;
  mainAppUrl: string;
  sitesAppUrl: string;
};

/** A project without a database is a static site: it gets where the API is, and nothing it could read. */
export function getAppEnv({
  access,
  project,
  target,
  urls: { adminAppUrl, apiUrl, mainAppUrl, sitesAppUrl },
}: {
  access: PreviewAccess | null;
  project: Project;
  target: Target;
  urls: AppUrls;
}) {
  const domain = target === "production" ? project.productionDomain : project.stagingDomain;
  const makesBrandPages = project.app === "api" || project.app === "brands";

  const shared = {
    NEXT_PUBLIC_API_URL: target === "preview" && project.app === "api" ? "" : apiUrl,
    NEXT_PUBLIC_APP_DOMAIN: target === "preview" ? "" : domain,
    ...(access && makesBrandPages ? { BRAND_PAGES_SECRET: access.brandPagesSecret } : {}),
  };

  if (!project.database) {
    return shared;
  }

  return {
    ...shared,
    DATABASE_URL: withVerifiedCertificate(requiredEnv("DATABASE_URL")),
    DATABASE_URL_UNPOOLED: requiredEnv("DATABASE_URL_UNPOOLED"),
    ...(project.app === "api" ? { ADMIN_APP_URL: adminAppUrl } : {}),
    ...(project.app === "main" ? {} : { MAIN_APP_URL: mainAppUrl }),
    ...(target === "preview" && project.app === "api" && process.env.PREVIEW_BLOG === "true"
      ? { NEWSLETTER_SIGNUP_SECRET: requiredEnv("NEWSLETTER_SIGNUP_SECRET") }
      : {}),
    ...(project.app === "sites" ? {} : { SITES_APP_URL: sitesAppUrl }),
    ...cacheEnvironment(access?.cache ?? null, project.app),
  };
}
