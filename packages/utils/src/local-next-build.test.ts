import { describe, expect, it } from "vitest";
import { localNextBuildExperimental } from "./local-next-build";

describe(localNextBuildExperimental, () => {
  it("enables worktree cache seeding and applies the queue core budget locally", () => {
    expect(localNextBuildExperimental({ ZOONK_QUEUE_CORES: "6" })).toStrictEqual({
      cpus: 6,
      turbopackSeedCacheFromWorktree: true,
    });

    expect(localNextBuildExperimental({})).toStrictEqual({ turbopackSeedCacheFromWorktree: true });
  });

  it("honors the ZOONK_TURBOPACK_SEED=0 kill switch and ignores invalid core values", () => {
    expect(
      localNextBuildExperimental({ ZOONK_QUEUE_CORES: "0", ZOONK_TURBOPACK_SEED: "0" }),
    ).toStrictEqual({});

    expect(
      localNextBuildExperimental({ ZOONK_QUEUE_CORES: "abc", ZOONK_TURBOPACK_SEED: "1" }),
    ).toStrictEqual({ turbopackSeedCacheFromWorktree: true });
  });

  it("returns empty on CI and Vercel so deployed builds stay untouched", () => {
    expect(localNextBuildExperimental({ CI: "true", ZOONK_QUEUE_CORES: "6" })).toStrictEqual({});
    expect(localNextBuildExperimental({ VERCEL: "1", ZOONK_QUEUE_CORES: "6" })).toStrictEqual({});
  });
});
