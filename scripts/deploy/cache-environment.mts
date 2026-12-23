import { createHmac } from "node:crypto";
import { z } from "zod";
import { vercel } from "./api.mts";
import { requiredEnv } from "./config.mts";

export type CourseCacheAccess = { bypass: string | null; secret: string };

const protectionBypassSchema = z.object({
  protectionBypass: z.record(z.string(), z.object({ scope: z.string() })).optional(),
});

/**
 * The secret comes from the PR database's address, so a run still working on a superseded API
 * deployment reaches the newer main app. Production and staging keep the projects' own values.
 */
async function previewBypass() {
  const { protectionBypass = {} } = protectionBypassSchema.parse(
    await vercel({ path: `/v9/projects/${requiredEnv("VERCEL_PROJECT_ID_MAIN")}` }),
  );

  const bypass = Object.entries(protectionBypass).find(
    ([, value]) => value.scope === "automation-bypass",
  );

  return bypass?.[0] ?? null;
}

export async function getPreviewCacheAccess(): Promise<CourseCacheAccess> {
  const bypass = await previewBypass();

  const secret = createHmac("sha256", requiredEnv("DATABASE_URL"))
    .update("app-cache-secret")
    .digest("hex");

  return { bypass, secret };
}

export function cacheEnvironment(cache: CourseCacheAccess | null, app: string) {
  return {
    ...(cache ? { APP_CACHE_SECRET: cache.secret } : {}),
    ...(cache?.bypass && app !== "main" ? { MAIN_CACHE_BYPASS_SECRET: cache.bypass } : {}),
  };
}
