import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CAS_LAST_USED_FILE,
  computeXcodeJobs,
  xcodebuildLocalArguments,
} from "./xcodebuild-args.mts";

describe("local xcodebuild arguments", () => {
  it("divides cores across queue slots and honors explicit overrides", () => {
    expect(computeXcodeJobs({ cpus: 16, override: undefined, slots: 3 })).toBe(5);
    expect(computeXcodeJobs({ cpus: 16, override: undefined, slots: 1 })).toBe(8);
    expect(computeXcodeJobs({ cpus: 4, override: undefined, slots: 8 })).toBe(1);
    expect(computeXcodeJobs({ cpus: 16, override: "6", slots: 3 })).toBe(6);

    expect(() => computeXcodeJobs({ cpus: 16, override: "0", slots: 3 })).toThrow(
      "ZOONK_XCODE_JOBS must be a positive integer.",
    );
  });

  it("returns empty flags in CI", () => {
    const args = xcodebuildLocalArguments({
      derivedDataPath: "/tmp/dd",
      environment: { CI: "true" },
      packagesArgs: ["-clonedSourcePackagesDirPath", "/tmp/pkg"],
      xcodeBuild: "27B52",
    });

    expect(args).toStrictEqual([]);
  });

  it("enables shared CAS and canonical prefix mappings for local Debug builds", () => {
    const base = mkdtempSync(path.join(tmpdir(), "zoonk-xcode-args-"));

    try {
      const casBaseDirectory = path.join(base, "cas");
      const derivedDataPath = path.join(base, "dd");
      const projectDirectory = path.join(base, "apple");
      const packagesDirectory = path.join(base, "pkgs");

      const args = xcodebuildLocalArguments({
        casBaseDirectory,
        configuration: "Debug",
        cpus: 16,
        derivedDataPath,
        environment: {},
        packagesArgs: [
          "-clonedSourcePackagesDirPath",
          packagesDirectory,
          "-onlyUsePackageVersionsFromResolvedFile",
        ],
        projectDirectory,
        slots: 3,
        xcodeBuild: "27B52",
      });

      expect(args).toContain("COMPILER_INDEX_STORE_ENABLE=NO");
      expect(args).toContain("-jobs");
      expect(args).toContain("5");
      expect(args).toContain("COMPILATION_CACHE_ENABLE_CACHING=YES");
      expect(args).toContain(`COMPILATION_CACHE_CAS_PATH=${path.join(casBaseDirectory, "27B52")}`);
      expect(args).toContain("COMPILATION_CACHE_LIMIT_SIZE=16384M");
      expect(args).toContain("SWIFT_ENABLE_PREFIX_MAPPING=YES");
      expect(args).toContain("SWIFT_ENABLE_PROJECT_PREFIX_MAPPING=YES");
      expect(args).toContain("CLANG_ENABLE_PREFIX_MAPPING=YES");
      expect(args).toContain("CLANG_ENABLE_PROJECT_PREFIX_MAPPING=YES");
      expect(existsSync(path.join(casBaseDirectory, "27B52", CAS_LAST_USED_FILE))).toBe(true);
    } finally {
      rmSync(base, { force: true, recursive: true });
    }
  });

  it("skips CAS and prefix mapping for Release builds and when ZOONK_XCODE_CAS=0", () => {
    const releaseArgs = xcodebuildLocalArguments({
      configuration: "Release",
      cpus: 16,
      derivedDataPath: "/tmp/dd",
      environment: {},
      packagesArgs: ["-clonedSourcePackagesDirPath", "/tmp/pkg"],
      slots: 3,
      xcodeBuild: "27B52",
    });

    expect(releaseArgs).toContain("COMPILER_INDEX_STORE_ENABLE=NO");
    expect(releaseArgs).not.toContain("COMPILATION_CACHE_ENABLE_CACHING=YES");

    const disabledArgs = xcodebuildLocalArguments({
      configuration: "Debug",
      cpus: 16,
      derivedDataPath: "/tmp/dd",
      environment: { ZOONK_XCODE_CAS: "0" },
      packagesArgs: ["-clonedSourcePackagesDirPath", "/tmp/pkg"],
      slots: 3,
      xcodeBuild: "27B52",
    });

    expect(disabledArgs).not.toContain("COMPILATION_CACHE_ENABLE_CACHING=YES");
  });
});
