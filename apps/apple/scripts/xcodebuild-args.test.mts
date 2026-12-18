import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CAS_LAST_USED_FILE,
  computeXcodeJobs,
  xcodebuildLocalArguments,
} from "./xcodebuild-args.mts";

const jobs = (options: Parameters<typeof computeXcodeJobs>[0]) => computeXcodeJobs(options);

describe("local xcodebuild arguments", () => {
  it("divides cores across queue slots and honors explicit and queue overrides", () => {
    expect(jobs({ cpus: 16, override: undefined, queueCores: undefined, slots: 3 })).toBe(5);
    expect(jobs({ cpus: 16, override: undefined, queueCores: undefined, slots: 2 })).toBe(6);
    expect(jobs({ cpus: 16, override: undefined, queueCores: undefined, slots: 1 })).toBe(6);
    expect(jobs({ cpus: 4, override: undefined, queueCores: undefined, slots: 8 })).toBe(1);
    expect(jobs({ cpus: 16, override: undefined, queueCores: "4", slots: 2 })).toBe(4);
    expect(jobs({ cpus: 16, override: undefined, queueCores: "12", slots: 1 })).toBe(6);
    expect(jobs({ cpus: 16, override: "7", queueCores: "4", slots: 3 })).toBe(7);

    expect(() => jobs({ cpus: 16, override: "0", slots: 3 })).toThrow(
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

  it("maps both realpath and logical symlinked paths for Swift and Clang prefix mappings", () => {
    const base = realpathSync(mkdtempSync(path.join(tmpdir(), "zoonk-xcode-symlink-")));

    try {
      const realRoot = path.join(base, "real");
      const linkedRoot = path.join(base, "link");
      const casBaseDirectory = path.join(base, "cas");
      const realApple = path.join(realRoot, "apple");
      const realPackages = path.join(realRoot, "pkgs");

      mkdirSync(realApple, { recursive: true });
      mkdirSync(realPackages, { recursive: true });
      symlinkSync(realRoot, linkedRoot);

      const linkedDerivedData = path.join(linkedRoot, "apple", "DerivedData", "Make");
      const realDerivedData = path.join(realRoot, "apple", "DerivedData", "Make");
      const linkedApple = path.join(linkedRoot, "apple");
      const linkedPackages = path.join(linkedRoot, "pkgs");

      const args = xcodebuildLocalArguments({
        casBaseDirectory,
        configuration: "Debug",
        cpus: 16,
        derivedDataPath: linkedDerivedData,
        environment: {},
        packagesArgs: ["-clonedSourcePackagesDirPath", linkedPackages],
        projectDirectory: linkedApple,
        slots: 2,
        xcodeBuild: "27B52",
      });

      const swiftMappings = args.find((arg) => arg.startsWith("SWIFT_OTHER_PREFIX_MAPPINGS="));
      const clangMappings = args.find((arg) => arg.startsWith("CLANG_OTHER_PREFIX_MAPPINGS="));

      expect(swiftMappings).toBeDefined();

      expect(clangMappings).toBe(
        swiftMappings?.replace("SWIFT_OTHER_PREFIX_MAPPINGS=", "CLANG_OTHER_PREFIX_MAPPINGS="),
      );

      const pairs = (swiftMappings ?? "").slice("SWIFT_OTHER_PREFIX_MAPPINGS=".length).split(" ");

      expect(pairs).toContain(`${realDerivedData}=/^dd`);
      expect(pairs).toContain(`${linkedDerivedData}=/^dd`);

      expect(pairs.indexOf(`${realDerivedData}=/^dd`)).toBeLessThan(
        pairs.indexOf(`${linkedDerivedData}=/^dd`),
      );

      expect(pairs).toContain(`${realApple}=/^apple`);
      expect(pairs).toContain(`${linkedApple}=/^apple`);

      expect(pairs.indexOf(`${realApple}=/^apple`)).toBeLessThan(
        pairs.indexOf(`${linkedApple}=/^apple`),
      );

      expect(pairs).toContain(`${realPackages}=/^packages`);
      expect(pairs).toContain(`${linkedPackages}=/^packages`);

      expect(pairs.indexOf(`${realPackages}=/^packages`)).toBeLessThan(
        pairs.indexOf(`${linkedPackages}=/^packages`),
      );
    } finally {
      rmSync(base, { force: true, recursive: true });
    }
  });
});
