import { createHmac } from "node:crypto";
import { type CourseCacheAccess, cacheEnvironment, previewBypass } from "./cache-environment.mts";
import { PROJECTS, requiredEnv } from "./config.mts";
import { getPreviewApps } from "./preview-apps.mts";

export type Target = "preview" | "staging" | "production";
export type Project = (typeof PROJECTS)[number];

export type PreviewAccess = {
  authSecret: string;
  brandPagesSecret: string;
  cache: CourseCacheAccess;
  followUpSecret: string;
};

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
    cache: { bypass: await previewBypass(), secret: previewSecret("app-cache-secret") },
    followUpSecret: previewSecret("app-follow-up-secret"),
  };
}

/**
 * Neon's URLs say `sslmode=require`, which pg 8 already treats as `verify-full` but warns about on
 * every boot, since pg 9 will stop verifying the certificate.
 */
function withVerifiedCertificate(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

/**
 * A preview without Admin, People or Sites has no address for it, so nothing calls one that isn't
 * there. A link to it opens production.
 */
export type AppUrls = {
  adminAppUrl: string | null;
  apiUrl: string;
  mainAppUrl: string;
  peopleAppUrl: string | null;
  schoolsAppUrl: string | null;
  sitesAppUrl: string | null;
  teamsAppUrl: string | null;
};

/**
 * Empty lets a preview use the address of its own deployment. Main and the API name the one
 * people open them at: a passkey is bound to that address, and people log in and approve with one.
 */
function getOwnDomain({
  apiUrl,
  mainAppUrl,
  project,
  target,
}: {
  apiUrl: string;
  mainAppUrl: string;
  project: Project;
  target: Target;
}): string {
  if (target === "preview") {
    const opened: Partial<Record<Project["app"], string>> = { api: apiUrl, main: mainAppUrl };
    const url = opened[project.app];
    return url ? new URL(url).host : "";
  }

  return target === "production" ? project.productionDomain : project.stagingDomain;
}

function nameAddresses(addresses: Record<string, string | null>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(addresses).flatMap(([name, url]) => (url ? [[name, url]] : [])),
  );
}

/**
 * A project without a database is a static site: it gets where the API is, and nothing it could
 * read. Nobody signs in on People, so it gets no secret that could open an account.
 */
export function getAppEnv({
  access,
  project,
  target,
  urls: { adminAppUrl, apiUrl, mainAppUrl, peopleAppUrl, schoolsAppUrl, sitesAppUrl, teamsAppUrl },
}: {
  access: PreviewAccess | null;
  project: Project;
  target: Target;
  urls: AppUrls;
}) {
  const makesBrandPages = project.app === "api" || project.app === "brands";

  const shared = {
    NEXT_PUBLIC_API_URL: target === "preview" && project.app === "api" ? "" : apiUrl,
    NEXT_PUBLIC_APP_DOMAIN: getOwnDomain({ apiUrl, mainAppUrl, project, target }),
    ...(access && makesBrandPages ? { BRAND_PAGES_SECRET: access.brandPagesSecret } : {}),
  };

  if (!project.database) {
    return shared;
  }

  return {
    ...shared,
    ...(access && project.app !== "people"
      ? { APP_FOLLOW_UP_SECRET: access.followUpSecret, BETTER_AUTH_SECRET: access.authSecret }
      : {}),
    DATABASE_URL: withVerifiedCertificate(requiredEnv("DATABASE_URL")),
    DATABASE_URL_UNPOOLED: requiredEnv("DATABASE_URL_UNPOOLED"),
    ...(project.app === "api" && adminAppUrl ? { ADMIN_APP_URL: adminAppUrl } : {}),
    ...(project.app === "main" ? {} : { MAIN_APP_URL: mainAppUrl }),
    ...(target === "preview" && project.app === "api" && getPreviewApps().includes("blog")
      ? { NEWSLETTER_SIGNUP_SECRET: requiredEnv("NEWSLETTER_SIGNUP_SECRET") }
      : {}),
    ...nameAddresses({
      PEOPLE_APP_URL: peopleAppUrl,
      SCHOOLS_APP_URL: schoolsAppUrl,
      SITES_APP_URL: sitesAppUrl,
      TEAMS_APP_URL: teamsAppUrl,
    }),
    ...cacheEnvironment(access?.cache ?? null, project.app),
  };
}
