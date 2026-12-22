import { createHmac } from "node:crypto";
import { z } from "zod";
import { vercel } from "./api.mts";
import { requiredEnv } from "./config.mts";

export type CourseCacheAccess = {
  bypass: string | null;
  sitesBypass: string | null;
  secret: string;
};

const protectionBypassSchema = z.object({
  protectionBypass: z.record(z.string(), z.object({ scope: z.string() })).optional(),
});

/**
 * The secret comes from the PR database's address, so a run still working on a superseded API
 * deployment reaches the newer main app. Production and staging keep the projects' own values.
 */
async function previewBypass(app: "main" | "sites") {
  const { protectionBypass = {} } = protectionBypassSchema.parse(
    await vercel({
      path: `/v9/projects/${requiredEnv(app === "main" ? "VERCEL_PROJECT_ID_MAIN" : "VERCEL_PROJECT_ID_SITES")}`,
    }),
  );

  const bypass = Object.entries(protectionBypass).find(
    ([, value]) => value.scope === "automation-bypass",
  );

  return bypass?.[0] ?? null;
}

export async function getPreviewCacheAccess(): Promise<CourseCacheAccess> {
  const [bypass, sitesBypass] = await Promise.all([previewBypass("main"), previewBypass("sites")]);

  const secret = createHmac("sha256", requiredEnv("DATABASE_URL"))
    .update("app-cache-secret")
    .digest("hex");

  return { bypass, secret, sitesBypass };
}

export function cacheEnvironment(cache: CourseCacheAccess | null, app: string) {
  return {
    ...(cache?.sitesBypass && app !== "sites"
      ? { SITES_CACHE_BYPASS_SECRET: cache.sitesBypass }
      : {}),
    ...(cache ? { APP_CACHE_SECRET: cache.secret } : {}),
    ...(cache?.bypass && app !== "main" ? { MAIN_CACHE_BYPASS_SECRET: cache.bypass } : {}),
  };
}
