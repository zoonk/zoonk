import { createHmac } from "node:crypto";
import { z } from "zod";
import { vercel } from "./api.mts";
import { PROJECTS, requiredEnv } from "./config.mts";

export type Target = "preview" | "staging" | "production";
export type Project = (typeof PROJECTS)[number];

export type PreviewAccess = { brandPagesSecret: string; bypass: string | null; secret: string };

export function getProject(app: Project["app"]): Project {
  const project = PROJECTS.find((candidate) => candidate.app === app);

  if (!project) {
    throw new Error(`Missing the ${app} project`);
  }

  return project;
}

const protectionBypassSchema = z.object({
  protectionBypass: z.record(z.string(), z.object({ scope: z.string() })).optional(),
});

function getPreviewSecret(use: string): string {
  return createHmac("sha256", requiredEnv("DATABASE_URL")).update(use).digest("hex");
}

/**
 * The secrets come from the PR database's address, so a run still working on a superseded API
 * deployment reaches the newer main app. Production and staging keep the projects' own values.
 */
export async function getPreviewAccess(): Promise<PreviewAccess> {
  const { protectionBypass = {} } = protectionBypassSchema.parse(
    await vercel({ path: `/v9/projects/${getProject("main").id}` }),
  );

  const bypass = Object.entries(protectionBypass).find(
    ([, value]) => value.scope === "automation-bypass",
  );

  return {
    brandPagesSecret: getPreviewSecret("brand-pages-secret"),
    bypass: bypass?.[0] ?? null,
    secret: getPreviewSecret("app-cache-secret"),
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

export type AppUrls = { adminAppUrl: string; apiUrl: string; mainAppUrl: string };

/** A project without a database is a static site: it gets where the API is, and nothing it could read. */
export function getAppEnv({
  access,
  project,
  target,
  urls: { adminAppUrl, apiUrl, mainAppUrl },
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
    ...(access ? { APP_CACHE_SECRET: access.secret } : {}),
    ...(access?.bypass && project.app !== "main"
      ? { MAIN_CACHE_BYPASS_SECRET: access.bypass }
      : {}),
  };
}

