type LocalNextBuildExperimental = { cpus?: number; turbopackSeedCacheFromWorktree?: boolean };

/** @public */
export function localNextBuildExperimental(
  environment: Record<string, string | undefined> = process.env,
): LocalNextBuildExperimental {
  if (environment.CI || environment.VERCEL) {
    return {};
  }

  const parsedCores = Number(environment.ZOONK_QUEUE_CORES);
  const cpus = Number.isInteger(parsedCores) && parsedCores > 0 ? parsedCores : undefined;

  // A seeded `next dev` starts no faster, and every worktree would pass on the last one's growing cache.
  const seed = environment.NODE_ENV === "production" && environment.ZOONK_TURBOPACK_SEED !== "0";

  return { ...(cpus ? { cpus } : {}), ...(seed ? { turbopackSeedCacheFromWorktree: true } : {}) };
}
