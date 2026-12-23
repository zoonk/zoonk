import { createHmac } from "node:crypto";
import {
  type CourseCacheAccess,
  cacheEnvironment,
  getPreviewCacheAccess,
} from "./cache-environment.mts";
import { PROJECTS, requiredEnv } from "./config.mts";

export type Target = "preview" | "staging" | "production";
export type Project = (typeof PROJECTS)[number];

export type PreviewAccess = {
  authSecret: string;
  brandPagesSecret: string;
  cache: CourseCacheAccess;
  followUpSecret: string;
};

/** Invented: what companies really pay is set in each project. Without one nobody can subscribe. */
const PREVIEW_AI_PRICE = "2";

/** One value every app of a preview works out alike, and no other preview has. */
function previewSecret(use: string): string {
  return createHmac("sha256", requiredEnv("DATABASE_URL")).update(use).digest("hex");
}

export function getProject(app: Project["app"]): Project {
  const project = PROJECTS.find((candidate) => candidate.app === app);

  if (!project) {
    throw new Error(`Missing the ${app} project`);
  }

  return project;
}

export async function getPreviewAccess(): Promise<PreviewAccess> {
  return {
    authSecret: previewSecret("auth-secret"),
    brandPagesSecret: previewSecret("brand-pages-secret"),
    cache: await getPreviewCacheAccess(),
    followUpSecret: previewSecret("app-follow-up-secret"),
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
  schoolsAppUrl: string;
  sitesAppUrl: string;
};

/**
 * Empty lets a preview use the address of its own deployment. Main names the one people open it at:
 * a passkey is bound to that address, and a company's owners approve with one.
 */
function getOwnDomain({
  mainAppUrl,
  project,
  target,
}: {
  mainAppUrl: string;
  project: Project;
  target: Target;
}): string {
  if (target === "preview") {
    return project.app === "main" ? new URL(mainAppUrl).host : "";
  }

  return target === "production" ? project.productionDomain : project.stagingDomain;
}

/** A project without a database is a static site: it gets where the API is, and nothing it could read. */
export function getAppEnv({
  access,
  project,
  target,
  urls: { adminAppUrl, apiUrl, mainAppUrl, schoolsAppUrl, sitesAppUrl },
}: {
  access: PreviewAccess | null;
  project: Project;
  target: Target;
  urls: AppUrls;
}) {
  const makesBrandPages = project.app === "api" || project.app === "brands";

  const shared = {
    NEXT_PUBLIC_API_URL: target === "preview" && project.app === "api" ? "" : apiUrl,
    NEXT_PUBLIC_APP_DOMAIN: getOwnDomain({ mainAppUrl, project, target }),
    ...(access && makesBrandPages ? { BRAND_PAGES_SECRET: access.brandPagesSecret } : {}),
  };

  if (!project.database) {
    return shared;
  }

  return {
    ...shared,
    ...(access
      ? {
          APP_FOLLOW_UP_SECRET: access.followUpSecret,
          BETTER_AUTH_SECRET: access.authSecret,
          BRAND_AI_PRICE: PREVIEW_AI_PRICE,
          // Everyone in a preview's schools is made up, so its key is made from what it already has.
          SCHOOLS_RECORDS_KEY: Buffer.from(access.authSecret, "hex").toString("base64"),
        }
      : {}),
    DATABASE_URL: withVerifiedCertificate(requiredEnv("DATABASE_URL")),
    DATABASE_URL_UNPOOLED: requiredEnv("DATABASE_URL_UNPOOLED"),
    ...(project.app === "api" ? { ADMIN_APP_URL: adminAppUrl } : {}),
    ...(project.app === "main" ? {} : { MAIN_APP_URL: mainAppUrl }),
    ...(target === "preview" && project.app === "api" && process.env.PREVIEW_BLOG === "true"
      ? { NEWSLETTER_SIGNUP_SECRET: requiredEnv("NEWSLETTER_SIGNUP_SECRET") }
      : {}),
    SCHOOLS_APP_URL: schoolsAppUrl,
    SITES_APP_URL: sitesAppUrl,
    ...cacheEnvironment(access?.cache ?? null, project.app),
  };
}
