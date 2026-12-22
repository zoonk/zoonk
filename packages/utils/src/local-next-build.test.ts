import { describe, expect, it } from "vitest";
import { localNextBuildExperimental } from "./local-next-build";

describe(localNextBuildExperimental, () => {
  it("seeds a local build's cache and applies the queue core budget", () => {
    expect(
      localNextBuildExperimental({ NODE_ENV: "production", ZOONK_QUEUE_CORES: "6" }),
    ).toStrictEqual({ cpus: 6, turbopackSeedCacheFromWorktree: true });
  });

  it("starts a dev server's cache empty, so worktrees don't pass on gigabytes to each other", () => {
    expect(localNextBuildExperimental({ NODE_ENV: "development" })).toStrictEqual({});
  });

  it("honors the ZOONK_TURBOPACK_SEED=0 kill switch and ignores invalid core values", () => {
    expect(
      localNextBuildExperimental({
        NODE_ENV: "production",
        ZOONK_QUEUE_CORES: "0",
        ZOONK_TURBOPACK_SEED: "0",
      }),
    ).toStrictEqual({});

    expect(
      localNextBuildExperimental({
        NODE_ENV: "production",
        ZOONK_QUEUE_CORES: "abc",
        ZOONK_TURBOPACK_SEED: "1",
      }),
    ).toStrictEqual({ turbopackSeedCacheFromWorktree: true });
  });

  it("returns empty on CI and Vercel so deployed builds stay untouched", () => {
    expect(localNextBuildExperimental({ CI: "true", NODE_ENV: "production" })).toStrictEqual({});
    expect(localNextBuildExperimental({ NODE_ENV: "production", VERCEL: "1" })).toStrictEqual({});
  });
});
