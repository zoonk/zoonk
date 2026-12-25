import { describe, expect, it } from "vitest";
import {
  isToolchainOutdated,
  readReleaseVersion,
} from "../../../../scripts/sandbox-toolchain-updates";
import { PINNED_SANDBOX_TOOLCHAINS } from "./sandbox-toolchain-versions";

describe("stable release responses", () => {
  it.each([
    ["julia", "v1.13.4", "1.13.4"],
    ["kotlin", "v2.5.0", "2.5.0"],
    ["scala", "3.10.1", "3.10.1"],
    ["swift", "swift-6.4.3-RELEASE", "6.4.3"],
    ["swift", "swift-5.10-RELEASE", "5.10.0"],
  ] as const)("reads %s tag %s", (language, tag, version) => {
    expect(
      readReleaseVersion({
        format: PINNED_SANDBOX_TOOLCHAINS[language].format,
        release: { draft: false, prerelease: false, tag_name: tag },
      }),
    ).toBe(version);
  });

  it.each([
    { draft: false, prerelease: true, tag_name: "v2.6.0" },
    { draft: true, prerelease: false, tag_name: "v2.6.0" },
    { draft: false, prerelease: false, tag_name: "v2.6.0-RC" },
  ])("rejects a GitHub release that is not stable (%j)", (response) => {
    expect(() => readReleaseVersion({ format: "github", release: response })).toThrow();
  });

  it("reads the TypeScript registry's latest dist-tag manifest", () => {
    expect(
      readReleaseVersion({
        format: PINNED_SANDBOX_TOOLCHAINS.typescript.format,
        release: { name: "typescript", tag: "latest", version: "7.0.2" },
      }),
    ).toBe("7.0.2");
  });

  it.each([{ version: "7.1.0-beta" }, {}])(
    "rejects a missing or unstable version (%j)",
    (response) => {
      expect(() => readReleaseVersion({ format: "version", release: response })).toThrow();
    },
  );
});

describe(isToolchainOutdated, () => {
  it.each([
    { latest: "2.0.0", outdated: true, pinned: "1.99.99" },
    { latest: "3.10.0", outdated: true, pinned: "3.9.99" },
    { latest: "3.10.10", outdated: true, pinned: "3.10.9" },
    { latest: "3.10.1", outdated: false, pinned: "3.10.1" },
    { latest: "3.10.1", outdated: false, pinned: "3.11.0" },
  ])("compares pinned $pinned with latest $latest", ({ latest, outdated, pinned }) => {
    expect(isToolchainOutdated({ latest, pinned })).toBe(outdated);
  });
});
